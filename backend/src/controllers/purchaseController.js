import PurchaseBill from '../models/PurchaseBill.js';
import Medicine from '../models/Medicine.js';
import { addInwardStock } from '../services/stockService.js';
import { postCompanyTransaction } from '../services/ledgerService.js';
import { quantityToBoxes } from '../services/unitConversionService.js';
import { withTransaction, withSession } from '../utils/withTransaction.js';
import { generateDocumentNumber } from '../utils/documentNumber.js';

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

export const getPurchaseBills = async (req, res, next) => {
  try {
    const { companyId, startDate, endDate } = req.query;
    const query = {};
    if (companyId) query.company = companyId;
    if (startDate || endDate) query.billDate = toDateFilter(startDate, endDate);

    const bills = await PurchaseBill.find(query)
      .populate('company', 'name code phone')
      .populate('items.medicine', 'brandName genericFormula packaging')
      .populate('receivedBy', 'name')
      .sort({ billDate: -1 });

    res.json({ success: true, data: bills });
  } catch (error) {
    next(error);
  }
};

export const getPurchaseBillById = async (req, res, next) => {
  try {
    const bill = await PurchaseBill.findById(req.params.id)
      .populate('company')
      .populate('items.medicine')
      .populate('receivedBy', 'name');

    if (!bill) return res.status(404).json({ success: false, message: 'Purchase bill not found' });
    res.json({ success: true, data: bill });
  } catch (error) {
    next(error);
  }
};

export const createPurchaseBill = async (req, res, next) => {
  try {
    const {
      billNumber,
      companyId,
      billDate,
      items, // array: [{ medicineId, batchNumber, expiryDate, packagingBought: { cartons, boxes }, bonusBoxes, costPriceBox, tpPriceBox, mrpPriceBox, tradeDiscountPercent }]
      paidAmount = 0,
      paymentMode = 'credit',
      notes = ''
    } = req.body;

    if (!companyId) {
      return res.status(400).json({ success: false, message: 'Please select the pharma company' });
    }
    if (!items || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Purchase bill must contain at least one item' });
    }

    // Pre-validate every item (medicine, batch number, expiry, whole-box quantities)
    for (const item of items) {
      if (!item.medicineId) {
        return res.status(400).json({ success: false, message: 'Every purchase item must include a medicine' });
      }
      if (!item.batchNumber || !item.batchNumber.trim()) {
        return res.status(400).json({ success: false, message: 'Every purchase item must include a batch number' });
      }
      if (!item.expiryDate || Number.isNaN(new Date(item.expiryDate).getTime())) {
        return res.status(400).json({ success: false, message: 'Every purchase item must include a valid expiry date' });
      }
      const medicine = await Medicine.findById(item.medicineId);
      if (!medicine) {
        return res.status(400).json({ success: false, message: `Medicine ID ${item.medicineId} not found` });
      }
      const totalBoxes = quantityToBoxes(item.packagingBought || {}, medicine.packaging);
      if (!Number.isInteger(Number(item.packagingBought?.cartons || 0)) ||
          !Number.isInteger(Number(item.packagingBought?.boxes || 0)) ||
          totalBoxes + (Math.floor(Number(item.bonusBoxes) || 0)) <= 0) {
        return res.status(400).json({ success: false, message: `Invalid inward quantity (whole boxes/cartons) for medicine ${medicine.brandName}` });
      }
    }

    const result = await withTransaction(async (session) => {
      let calculatedGross = 0;
      let calculatedDiscount = 0;
      const processedItems = [];

      // Process each item & inward stock
      for (const item of items) {
        const medicine = await withSession(Medicine.findById(item.medicineId), session);
        if (!medicine) {
          throw Object.assign(new Error(`Medicine ID ${item.medicineId} not found`), { statusCode: 400 });
        }

        // Convert received cartons/boxes into whole boxes using the medicine pack size
        const totalBoxes = quantityToBoxes(item.packagingBought || {}, medicine.packaging);
        const bonusBoxes = Math.floor(Number(item.bonusBoxes) || 0); // free scheme boxes (e.g. 100+10)

        const costPerBox = Number(item.costPriceBox) || medicine.pricing.costPerBox;
        const tpPerBox = Number(item.tpPriceBox) || medicine.pricing.tpPerBox;
        const mrpPerBox = Number(item.mrpPriceBox) || medicine.pricing.mrpPerBox;

        const grossLine = totalBoxes * costPerBox;
        const tradeDiscountPercent = Number(item.tradeDiscountPercent) || 0;
        const discountLine = (grossLine * tradeDiscountPercent) / 100;
        const lineTotal = grossLine - discountLine;

        calculatedGross += grossLine;
        calculatedDiscount += discountLine;

        processedItems.push({
          medicine: medicine._id,
          batchNumber: item.batchNumber.trim().toUpperCase(),
          expiryDate: new Date(item.expiryDate),
          packagingBought: {
            cartons: Number(item.packagingBought?.cartons) || 0,
            boxes: Number(item.packagingBought?.boxes) || 0
          },
          totalBoxes,
          bonusBoxes,
          costPriceBox: costPerBox,
          tpPriceBox: tpPerBox,
          mrpPriceBox: mrpPerBox,
          tradeDiscountPercent,
          cashDiscountPercent: Number(item.cashDiscountPercent) || 0,
          lineTotal: Math.round(lineTotal * 100) / 100
        });
      }

      const netAmount = Math.round((calculatedGross - calculatedDiscount) * 100) / 100;
      const finalBillNumber = (billNumber && billNumber.trim()) ? billNumber.trim() : generateDocumentNumber('PUR');

      // 1. Create Purchase Bill (single atomic transaction)
      const [purchaseBill] = await PurchaseBill.create([{
        billNumber: finalBillNumber,
        company: companyId,
        billDate: billDate ? new Date(billDate) : new Date(),
        items: processedItems,
        grossAmount: Math.round(calculatedGross * 100) / 100,
        totalDiscountAmount: Math.round(calculatedDiscount * 100) / 100,
        netAmount,
        paidAmount: Number(paidAmount) || 0,
        paymentMode,
        notes,
        receivedBy: req.user?._id
      }], session ? { session } : undefined);

      // 2. Add Stock for each batch (including free scheme bonus boxes)
      for (const item of processedItems) {
        const totalStockToAdd = item.totalBoxes + item.bonusBoxes;
        await addInwardStock({
          medicineId: item.medicine,
          batchNumber: item.batchNumber,
          expiryDate: item.expiryDate,
          costPriceBox: item.costPriceBox,
          tpPriceBox: item.tpPriceBox,
          mrpPriceBox: item.mrpPriceBox,
          totalBoxes: totalStockToAdd,
          supplierCompanyId: companyId,
          purchaseBillId: purchaseBill._id,
          warehouseRack: 'A-1'
        }, session);
      }

      // 3. Post to Company Ledger (credit increases our payable to company)
      if (netAmount > 0 || Number(paidAmount) > 0) {
        await postCompanyTransaction({
          companyId,
          transactionType: 'purchase',
          referenceNo: purchaseBill.billNumber,
          debit: Number(paidAmount) || 0,
          credit: netAmount,
          paymentMethod: paymentMode,
          description: `Inward Purchase Bill #${purchaseBill.billNumber} (${processedItems.length} items)`,
          recordedBy: req.user?._id,
          session
        });
      }

      return { purchaseBill };
    });

    res.status(201).json({
      success: true,
      message: 'Purchase bill created and stock updated successfully',
      data: result.purchaseBill
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    if (error?.code === 11000) {
      return res.status(400).json({ success: false, message: `Purchase bill number '${req.body.billNumber}' already exists. Use a unique bill number.` });
    }
    next(error);
  }
};
