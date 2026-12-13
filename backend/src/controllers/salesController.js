import {exportChunk} from '../utils/reportRange.js';
import BatchStock from '../models/BatchStock.js';
import mongoose from 'mongoose';
import { tradeTotals } from '../utils/reportTotals.js';
import { toDateFilter } from '../utils/reportRange.js';
import { recordAudit } from '../services/auditService.js';
import { cancelInvoice } from '../services/invoiceCancellation.js';
import { reviseInvoice } from '../services/invoiceRevision.js';
import { nonNegative, wholeQuantity, percentage, validatePayment, validateItems } from '../utils/billingValidation.js';
import SalesBill from '../models/SalesBill.js';
import Customer from '../models/Customer.js';
import Medicine from '../models/Medicine.js';
import { allocateBatchesFEFO } from '../services/fefoEngine.js';
import { deductSalesStock, invalidateSalesStock } from '../services/stockService.js';
import { postCustomerTransaction } from '../services/ledgerService.js';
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

export const getSalesBills = async (req, res, next) => {
  try {
    const { customerId, deliveryStatus, startDate, endDate, billerId } = req.query;
    if (customerId && !mongoose.isObjectIdOrHexString(customerId)) return res.status(400).json({message:'Invalid party.'});
    const party = customerId ? new mongoose.Types.ObjectId(customerId) : null;
    const query = req.user.workspaceRole === 'salesman' ? { biller: req.user._id } : {};
    if (customerId) query.customer = customerId;
    if (deliveryStatus) query.deliveryStatus = deliveryStatus;
    if (billerId && req.user.workspaceRole === 'owner') query.biller = billerId;
    if (startDate || endDate) query.invoiceDate = toDateFilter(startDate, endDate);

    if (req.query.view === 'dispatch') {
      if (req.user.workspaceRole !== 'owner') {
        return res.status(403).json({ success: false, message: 'Only the owner can open dispatch invoices.' });
      }
      const data = await SalesBill.find({ ...query, cancelledAt: null,
        deliveryStatus: { $in: [DELIVERY_STATUSES.PENDING, DELIVERY_STATUSES.DISPATCHED] } })
        .select('invoiceNumber customer paymentMode creditAmount netAmount deliveryStatus')
        .populate('customer', 'storeName routeArea phone').sort({ invoiceDate: -1 }).lean();
      return res.json({ success: true, data });
    }

    if (req.query.view === 'register') {
      const page = Number(req.query.page || 1);
      const search = req.query.search || '';
      if (!Number.isSafeInteger(page) || page < 1 || typeof search !== 'string' || search.length > 120) {
        return res.status(400).json({ success: false, message: 'Invalid invoice page or search term.' });
      }
      if (search.trim().startsWith('=')) {
        query.invoiceNumber=search.trim().slice(1).trim();
      } else if (search.trim()) {
        const literal = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const match = { $regex: literal, $options: 'i' };
        const customers = await Customer.find({ storeName: match }).select('_id').lean();
        query.$or = [{ invoiceNumber: match }, { customer: { $in: customers.map(row => row._id) } }, { 'items.medicineName': match }];
      }
      const pageSize = 50;
      const bills = SalesBill.find(query).select('invoiceNumber invoiceDate customer netAmount paidAmount creditAmount cancelledAt')
        .populate('customer', 'storeName').sort({ invoiceDate: -1, _id: -1 }).lean();
      if(req.query.exportAfter) return res.json(await exportChunk(bills,req.query.exportAfter,{invoiceDate:-1,_id:-1}));
      if (req.query.page) bills.skip((page - 1) * pageSize).limit(pageSize + 1);
      const [data, totals] = await Promise.all([bills,
        req.query.totals==='1' && req.user.workspaceRole==='owner' ? tradeTotals(true,party,query.invoiceDate) : null]);
      return res.json({ success: true, totals, hasMore: Boolean(req.query.page) && data.length > pageSize,
        data: req.query.page ? data.slice(0, pageSize) : data });
    }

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
    const requested = items.map(item => {
      const billableBoxes = wholeQuantity(item.boxes, 'Boxes');
      const bonusBoxes = wholeQuantity(item.bonusBoxes, 'Bonus boxes');
      if (!billableBoxes || !Number.isSafeInteger(billableBoxes + bonusBoxes)) {
        throw Object.assign(new Error('Enter at least one paid whole box and a valid total quantity.'), { statusCode: 400 });
      }
      percentage(item.discountPercent);
      if (item.tpPriceBox != null) nonNegative(item.tpPriceBox, 'Sale price');
      return { ...item, billableBoxes, bonusBoxes };
    });

    const result = await withTransaction(async (session) => {
      const customer = await withSession(Customer.findById(customerId).select('currentBalance creditLimit isActive'), session);
      if (!customer?.isActive) {
        throw Object.assign(new Error('Medical store / customer not found'), { statusCode: 404 });
      }
      const medicineIds = [...new Set(requested.map(item => String(item.medicineId).toLowerCase()))];
      if (medicineIds.some(id => !/^[a-f0-9]{24}$/.test(id))) {
        throw Object.assign(new Error('Choose a valid medicine for every invoice line.'), { statusCode: 400 });
      }
      const medicines = await withSession(Medicine.find({ _id: { $in: medicineIds } })
        .select('brandName strength pricing isActive'), session);
      const catalog = new Map(medicines.map(medicine => [String(medicine._id), medicine]));
      let calculatedGross = 0;
      let calculatedDiscount = 0;
      let totalCostOfGoodsSold = 0;
      const processedItems = [];

      // One ordered read and one guarded write for automatic multi-line invoices.
      // Manual overrides retain the existing per-line checks, including mixed orders.
      const pooled = requested.length>1 && !requested.some(line=>line.manualBatchId);
      const pools = new Map(medicineIds.map(id=>[id,[]]));
      const deductions = new Map();
      if(pooled){
        const batches=await BatchStock.find({medicine:{$in:medicineIds},isDamaged:false,
          totalBoxesAvailable:{$gt:0},expiryDate:{$gt:new Date()}})
          .select('medicine batchNumber totalBoxesAvailable expiryDate costPriceBox tpPriceBox mrpPriceBox')
          .sort({medicine:1,expiryDate:1}).session(session).lean();
        for(const batch of batches) pools.get(String(batch.medicine)).push(batch);
      }
      // 1. Process items and allocate stock via FEFO (auto or manual batch)
      for (const item of requested) {
        const medicine = catalog.get(String(item.medicineId).toLowerCase());
        if (!medicine?.isActive) {
          throw Object.assign(new Error(`Medicine ${item.medicineId} not found`), { statusCode: 400 });
        }

        // Total whole boxes requested (billable) + free scheme bonus boxes
        const { billableBoxes, bonusBoxes } = item;
        const totalBoxesToDeduct = billableBoxes + bonusBoxes;

        // FEFO auto-allocation across batches (or manual batch override)
        const batchAllocations = await allocateBatchesFEFO(
          medicine._id,
          totalBoxesToDeduct,
          item.manualBatchId || null,
          session, pooled ? pools.get(String(medicine._id)) : null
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
          if(pooled){
            const id=String(alloc.batchStockId);
            deductions.set(id,(deductions.get(id)||0)+alloc.allocatedBoxes);
          }else await deductSalesStock(alloc.batchStockId, alloc.allocatedBoxes, session);

          billableLeft -= takeBillable;
          bonusLeft -= takeBonus;
        }
      }

      if(deductions.size){
        const now=new Date();
        const writes=Array.from(deductions,([_id,qty])=>({updateOne:{
          filter:{_id,totalBoxesAvailable:{$gte:qty},isDamaged:false,expiryDate:{$gt:now}},
          update:{$inc:{totalBoxesAvailable:-qty}}
        }}));
        const result=await BatchStock.bulkWrite(writes,{session});
        if(result.matchedCount!==writes.length)throw Object.assign(new Error('Stock changed. Refresh and retry.'),{statusCode:409});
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

    await invalidateSalesStock();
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

export async function reviseSalesBill(req, res, next) {
  try {
    const bill = await reviseInvoice(req.params.id, req.body || {}, req.user._id);
    res.json({ success: true, data: bill });
  } catch (error) {
    if (error.nextStep) return res.status(error.statusCode).json({ success: false, message: error.message, nextStep: error.nextStep });
    if (/Insufficient|expired|damaged|Selected batch not found/i.test(error.message || '') && !error.statusCode) error.statusCode = 400;
    return next(error);
  }
}
