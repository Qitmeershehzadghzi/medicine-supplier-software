import { recordAudit } from '../services/auditService.js';
import { cancelInvoice } from '../services/invoiceCancellation.js';
import { nonNegative, wholeQuantity, percentage, validatePayment, validateItems } from '../utils/billingValidation.js';
import SalesBill from '../models/SalesBill.js';
import Customer from '../models/Customer.js';
import Medicine from '../models/Medicine.js';
import { allocateBatchesFEFO } from '../services/fefoEngine.js';
import { deductSalesStock } from '../services/stockService.js';
import { postCustomerTransaction } from '../services/ledgerService.js';
import { quantityToBoxes } from '../services/unitConversionService.js';
import { withTransaction, withSession } from '../utils/withTransaction.js';
import { generateDocumentNumber } from '../utils/documentNumber.js';
import { PAYMENT_MODES, DELIVERY_STATUSES } from '../config/constants.js';

function invoiceResponse(invoice, role) {
  if (role === 'owner') return invoice;
  const data = invoice.toObject();
  delete data.totalProfit;
  for (const item of data.items) delete item.unitCostBox;
  return data;
}

const toDateFilter = (startDate, endDate) => {
  const range = {};
  if (startDate) range.$gte = new Date(startDate);
  if (endDate) {
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);
    range.$lte = end;
  }
  return range;
};

export const getSalesBills = async (req, res, next) => {
  try {
    const { customerId, deliveryStatus, startDate, endDate, billerId } = req.query;
    const query = req.user.workspaceRole === 'salesman' ? { biller: req.user._id } : {};
    if (customerId) query.customer = customerId;
    if (deliveryStatus) query.deliveryStatus = deliveryStatus;
    if (billerId && req.user.workspaceRole === 'owner') query.biller = billerId;
    if (startDate || endDate) query.invoiceDate = toDateFilter(startDate, endDate);

    const bills = await SalesBill.find(query)
      .populate('customer', 'storeName ownerName phone address routeArea drugLicenseNo creditLimit currentBalance')
      .populate('biller', 'name username')
      .populate('deliveryBoy', 'name phone')
      .populate('items.medicine', 'brandName genericFormula strength packaging')
      .sort({ invoiceDate: -1 });

    res.json({ success: true, data: bills.map(bill => invoiceResponse(bill, req.user.workspaceRole)) });
  } catch (error) {
    next(error);
  }
};

export const getSalesBillById = async (req, res, next) => {
  try {
    const filter = { _id: req.params.id };
    if (req.user.workspaceRole === 'salesman') filter.biller = req.user._id;
    const bill = await SalesBill.findOne(filter)
      .populate('customer')
      .populate('biller', 'name username')
      .populate('deliveryBoy', 'name phone')
      .populate('items.medicine');

    if (!bill) return res.status(404).json({ success: false, message: 'Sales invoice not found' });
    res.json({ success: true, data: invoiceResponse(bill, req.user.workspaceRole) });
  } catch (error) {
    next(error);
  }
};

export const createSalesBill = async (req, res, next) => {
  try {
    const {
      customerId,
      items, // array: [{ medicineId, manualBatchId, boxes, bonusBoxes, tpPriceBox, discountPercent }]
      paymentMode = PAYMENT_MODES.CREDIT,
      paidAmount = 0,
      notes = ''
    } = req.body;

    validateItems(items);
    validatePayment(paymentMode, paidAmount, Infinity);
    if (!items || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Invoice must contain at least one medicine' });
    }

    const customer = await Customer.findById(customerId);
    if (!customer || !customer.isActive) {
      return res.status(404).json({ success: false, message: 'Medical store / customer not found' });
    }

    // Pre-validate medicines + whole-box quantities before touching stock/ledger
    for (const item of items) {
      wholeQuantity(item.bonusBoxes, 'Bonus boxes');
      percentage(item.discountPercent);
      if (item.tpPriceBox != null) nonNegative(item.tpPriceBox, 'Sale price');
      const medicine = await Medicine.findById(item.medicineId);
      if (!medicine || !medicine.isActive) {
        return res.status(400).json({ success: false, message: `Medicine ${item.medicineId} not found` });
      }
      const billableBoxes = quantityToBoxes({ boxes: item.boxes }, medicine.packaging);
      const bonusBoxes = Math.floor(Number(item.bonusBoxes) || 0);
      if (!Number.isInteger(Number(item.boxes)) || billableBoxes <= 0) {
        return res.status(400).json({ success: false, message: `Please enter whole boxes (at least 1) for medicine ${medicine.brandName}` });
      }
      if (bonusBoxes < 0) {
        return res.status(400).json({ success: false, message: `Invalid bonus boxes for medicine ${medicine.brandName}` });
      }
    }

    const result = await withTransaction(async (session) => {
      let calculatedGross = 0;
      let calculatedDiscount = 0;
      let totalCostOfGoodsSold = 0;
      const processedItems = [];

      // 1. Process items and allocate stock via FEFO (auto or manual batch)
      for (const item of items) {
        const medicine = await withSession(Medicine.findById(item.medicineId), session);
        if (!medicine) {
          throw Object.assign(new Error(`Medicine ${item.medicineId} not found`), { statusCode: 400 });
        }

        // Total whole boxes requested (billable) + free scheme bonus boxes
        const billableBoxes = quantityToBoxes({ boxes: item.boxes }, medicine.packaging);
        const bonusBoxes = Math.floor(Number(item.bonusBoxes) || 0);
        const totalBoxesToDeduct = billableBoxes + bonusBoxes;

        if (totalBoxesToDeduct <= 0) {
          throw Object.assign(new Error(`Invalid quantity for medicine ${medicine.brandName}`), { statusCode: 400 });
        }

        // FEFO auto-allocation across batches (or manual batch override)
        const batchAllocations = await allocateBatchesFEFO(
          medicine._id,
          totalBoxesToDeduct,
          item.manualBatchId || null,
          session
        );

        // Distribute boxes across allocated batches, keeping the billable /
        // bonus split exact so billable units are NEVER double-counted when a
        // single line spans more than one batch.
        let billableLeft = billableBoxes;
        let bonusLeft = bonusBoxes;

        for (const alloc of batchAllocations) {
          const takeBillable = Math.min(alloc.allocatedBoxes, billableLeft);
          const takeBonus = Math.min(alloc.allocatedBoxes - takeBillable, bonusLeft);

          const tpPerBox = Number(item.tpPriceBox ?? alloc.tpPriceBox ?? medicine.pricing.tpPerBox);
          const mrpPerBox = alloc.mrpPriceBox || medicine.pricing.mrpPerBox;
          const costPerBox = alloc.costPriceBox ?? medicine.pricing.costPerBox;

          const grossLine = takeBillable * tpPerBox;
          const discPercent = Number(item.discountPercent) || 0;
          const discountLine = (grossLine * discPercent) / 100;
          const lineTotal = grossLine - discountLine;

          calculatedGross += grossLine;
          calculatedDiscount += discountLine;
          totalCostOfGoodsSold += alloc.allocatedBoxes * costPerBox;

          processedItems.push({
            medicine: medicine._id,
            medicineName: medicine.brandName,
            medicineStrength: medicine.strength,
            batchStock: alloc.batchStockId,
            batchNumber: alloc.batchNumber,
            expiryDate: alloc.expiryDate,
            quantityBoxes: takeBillable,
            bonusBoxes: takeBonus,
            unitCostBox: costPerBox,
            tpPriceBox: tpPerBox,
            mrpPriceBox: mrpPerBox,
            discountPercent: discPercent,
            lineTotal: Math.round(lineTotal * 100) / 100
          });

          // Deduct physical stock from this batch (billable + bonus boxes)
          await deductSalesStock(alloc.batchStockId, alloc.allocatedBoxes, session);

          billableLeft -= takeBillable;
          bonusLeft -= takeBonus;
        }
      }

      const netAmount = Math.round(processedItems.reduce((sum, item) => sum + item.lineTotal, 0) * 100) / 100;
      calculatedDiscount = calculatedGross - netAmount;
      validatePayment(paymentMode, paidAmount, netAmount);
      const numericPaid = Number(paidAmount) || 0;
      const creditAmount = paymentMode === PAYMENT_MODES.CASH
        ? 0
        : Math.round(Math.max(0, netAmount - numericPaid) * 100) / 100;

      // 2. Customer credit-limit projection (warning, does not hard-block billers)
      const projectedBalance = Math.round(((customer.currentBalance || 0) + creditAmount) * 100) / 100;
      let creditWarning = null;
      if (projectedBalance > customer.creditLimit) {
        creditWarning = `Warning: Customer credit limit of Rs. ${customer.creditLimit.toLocaleString()} exceeded! New balance will be Rs. ${projectedBalance.toLocaleString()}`;
      }

      const totalProfit = Math.round((netAmount - totalCostOfGoodsSold) * 100) / 100;
      const invoiceNumber = generateDocumentNumber('INV');

      // 3. Create Sales Bill Record (single atomic transaction)
      const [salesBill] = await SalesBill.create([{
        invoiceNumber,
        customer: customerId,
        biller: req.user?._id,
        invoiceDate: new Date(),
        items: processedItems,
        grossAmount: Math.round(calculatedGross * 100) / 100,
        totalDiscountAmount: Math.round(calculatedDiscount * 100) / 100,
        netAmount,
        paymentMode,
        paidAmount: paymentMode === PAYMENT_MODES.CASH ? netAmount : numericPaid,
        creditAmount,
        deliveryStatus: DELIVERY_STATUSES.PENDING,
        totalProfit,
        notes
      }], session ? { session } : undefined);

      // 4. Post Customer Ledger entry
      if (netAmount > 0) {
        await postCustomerTransaction({
          customerId,
          transactionType: 'sale',
          referenceNo: salesBill.invoiceNumber,
          debit: netAmount,
          credit: paymentMode === PAYMENT_MODES.CASH ? netAmount : numericPaid,
          paymentMethod: paymentMode,
          description: `Wholesale Sales Bill #${salesBill.invoiceNumber} (${processedItems.length} items)`,
          recordedBy: req.user?._id,
          session
        });
      }

      await recordAudit({ actor: req.user._id, action: 'created', entity: 'invoice', entityId: salesBill._id, after: salesBill.toObject() }, session);
      return { salesBill, creditWarning, itemCount: processedItems.length };
    });

    res.status(201).json({
      success: true,
      message: 'Sales invoice generated successfully',
      creditWarning: result.creditWarning,
      data: invoiceResponse(result.salesBill, req.user.workspaceRole)
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    if (/Insufficient|insufficient|expired|damaged/i.test(error.message || '')) {
      return res.status(400).json({ success: false, message: error.message });
    }
    next(error);
  }
};

export async function cancelSalesBill(req, res, next) {
  try {
    const data = await cancelInvoice(req.params.id, req.body?.reason, req.user._id);
    res.json({ success: true, data });
  } catch (error) {
    if (error.nextStep) return res.status(error.statusCode).json({ success: false, message: error.message, nextStep: error.nextStep });
    return next(error);
  }
}
