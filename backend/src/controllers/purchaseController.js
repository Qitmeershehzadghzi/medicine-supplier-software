import {exportChunk} from '../utils/reportRange.js';
import mongoose from 'mongoose';
import { tradeTotals } from '../utils/reportTotals.js';
import { toDateFilter, registerPage, textFilter } from '../utils/reportRange.js';
import { recordAudit } from '../services/auditService.js';
import { nonNegative, wholeQuantity, percentage, validatePayment, validateItems, purchaseLineAmounts } from '../utils/billingValidation.js';
import PurchaseBill from '../models/PurchaseBill.js';
import Medicine from '../models/Medicine.js';
import Company from '../models/Company.js';
import { addInwardStock } from '../services/stockService.js';
import { postCompanyTransaction } from '../services/ledgerService.js';
import { quantityToBoxes } from '../services/unitConversionService.js';
import { withTransaction, withSession } from '../utils/withTransaction.js';
import { generateDocumentNumber } from '../utils/documentNumber.js';
import { deleteCache } from '../services/cacheService.js';

export const getPurchaseBills = async (req, res, next) => {
  try {
    const { companyId, startDate, endDate } = req.query;
    if (companyId && !mongoose.isObjectIdOrHexString(companyId)) return res.status(400).json({message:'Invalid party.'});
    const party = companyId ? new mongoose.Types.ObjectId(companyId) : null;
    const query = {};
    if (companyId) query.company = companyId;
    if (startDate || endDate) query.billDate = toDateFilter(startDate, endDate);

    if(req.query.view==='register'){
      if(req.query.search) query.billNumber=textFilter(req.query.search);
      const bills=PurchaseBill.find(query).select('billNumber billDate company netAmount paidAmount')
        .sort({billDate:-1,_id:-1}).populate('company','name').lean();
      if(req.query.exportAfter) return res.json(await exportChunk(bills,req.query.exportAfter,{billDate:-1,_id:-1}));
      if(req.query.page){
        const {skip,limit}=registerPage(req.query.page);
        bills.skip(skip).limit(limit);
      }
      const [rows,totals]=await Promise.all([bills, req.query.totals==='1' && req.user.workspaceRole==='owner'
        ? tradeTotals(false,party,query.billDate) : null]);
      return res.json({success:true,totals,hasMore:!!req.query.page && rows.length>50,data:req.query.page?rows.slice(0,50):rows});
    }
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
    validateItems(items);
    validatePayment(paymentMode, paidAmount, Infinity);
    if (!items || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Purchase bill must contain at least one item' });
    }

    const company = await Company.findById(companyId);
    if (!company || !company.isActive) return res.status(400).json({ success: false, message: 'Select an active company' });
    if (billDate && !Number.isFinite(new Date(billDate).getTime())) throw Object.assign(new Error('Invalid bill date'), { statusCode: 400 });

    // Pre-validate every item (medicine, batch number, expiry, whole-box quantities)
    for (const item of items) {
      if (item.updateCatalogPrices !== undefined && typeof item.updateCatalogPrices !== 'boolean') {
        return res.status(400).json({ success: false, message: 'Choose whether to update the default prices.' });
      }
      if (item.updateCatalogPrices && req.user.workspaceRole !== 'owner') {
        return res.status(403).json({ success: false, message: 'Only the owner can change default medicine prices.' });
      }
      wholeQuantity(item.bonusBoxes, 'Bonus boxes');
      percentage(item.tradeDiscountPercent);
      percentage(item.cashDiscountPercent, 'Cash discount');
      wholeQuantity(item.packagingBought?.cartons, 'Cartons');
      wholeQuantity(item.packagingBought?.boxes, 'Boxes');
      for (const key of ['costPriceBox', 'tpPriceBox', 'mrpPriceBox']) if (item[key] != null) nonNegative(item[key], key);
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
      if (!medicine.isActive || String(medicine.company) !== String(companyId)) throw Object.assign(new Error('Medicine must belong to the selected active company'), { statusCode: 400 });
      if (new Date(item.expiryDate) <= new Date()) throw Object.assign(new Error('Cannot purchase expired stock'), { statusCode: 400 });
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
      const priceUpdates = new Map();

      // Process each item & inward stock
      for (const item of items) {
        const medicine = await withSession(Medicine.findById(item.medicineId), session);
        if (!medicine || !medicine.isActive || String(medicine.company) !== String(companyId)) {
          throw Object.assign(new Error(`Medicine ID ${item.medicineId} not found`), { statusCode: 400 });
        }

        // Convert received cartons/boxes into whole boxes using the medicine pack size
        const totalBoxes = quantityToBoxes(item.packagingBought || {}, medicine.packaging);
        const bonusBoxes = Math.floor(Number(item.bonusBoxes) || 0); // free scheme boxes (e.g. 100+10)

        const costPerBox = Number(item.costPriceBox ?? medicine.pricing.costPerBox);
        const tpPerBox = Number(item.tpPriceBox ?? medicine.pricing.tpPerBox);
        const mrpPerBox = Number(item.mrpPriceBox ?? medicine.pricing.mrpPerBox);
        if (item.updateCatalogPrices) {
          if (priceUpdates.has(medicine.id)) {
            throw Object.assign(new Error('Choose one line to update the default prices for ' + medicine.brandName), { statusCode: 400 });
          }
          priceUpdates.set(medicine.id, { medicine, prices: { costPerBox, tpPerBox, mrpPerBox } });
        }

        const tradeDiscountPercent = percentage(item.tradeDiscountPercent);
        const amounts = purchaseLineAmounts(totalBoxes, bonusBoxes, costPerBox, tradeDiscountPercent, item.cashDiscountPercent);
        const lineTotal = amounts.net;
        calculatedGross += amounts.gross;
        calculatedDiscount += amounts.discount;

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
      validatePayment(paymentMode, paidAmount, netAmount);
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
        paidAmount: paymentMode === 'cash' ? netAmount : Number(paidAmount),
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
          costPriceBox: totalStockToAdd > 0 ? item.lineTotal / totalStockToAdd : 0,
          tpPriceBox: item.tpPriceBox,
          mrpPriceBox: item.mrpPriceBox,
          totalBoxes: totalStockToAdd,
          supplierCompanyId: companyId,
          purchaseBillId: purchaseBill._id,
          warehouseRack: 'A-1'
        }, session);
      }

      for (const { medicine, prices } of priceUpdates.values()) {
        if (Object.entries(prices).every(([key, value]) => value === medicine.pricing[key])) continue;
        const before = medicine.toObject();
        for (const [key, value] of Object.entries(prices)) medicine.set('pricing.' + key, value);
        await medicine.save({ session });
        await recordAudit({ actor: req.user._id, action: 'rates changed', entity: 'medicine', entityId: medicine._id,
          reason: 'Stock receipt ' + purchaseBill.billNumber, before, after: medicine.toObject() }, session);
      }

      // 3. Post to Company Ledger (credit increases our payable to company)
      if (netAmount > 0 || Number(paidAmount) > 0) {
        await postCompanyTransaction({
          companyId,
          transactionType: 'purchase',
          referenceNo: purchaseBill.billNumber,
          debit: paymentMode === 'cash' ? netAmount : Number(paidAmount),
          credit: netAmount,
          paymentMethod: paymentMode,
          description: `Inward Purchase Bill #${purchaseBill.billNumber} (${processedItems.length} items)`,
          recordedBy: req.user?._id,
          session
        });
      }

      await recordAudit({ actor: req.user._id, action: 'created', entity: 'purchase', entityId: purchaseBill._id, after: purchaseBill.toObject() }, session);
      return { purchaseBill, updatePrices: priceUpdates.size > 0 };
    });

    if (result.updatePrices) await deleteCache('medicines:*');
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
