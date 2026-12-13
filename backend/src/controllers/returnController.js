import {exportChunk} from '../utils/reportRange.js';
import { registerPage, toDateFilter } from '../utils/reportRange.js';
import { recordAudit } from '../services/auditService.js';
import PurchaseBill from '../models/PurchaseBill.js';
import SalesBill from '../models/SalesBill.js';
import Customer from '../models/Customer.js';
import Company from '../models/Company.js';
import ReturnClaim from '../models/ReturnClaim.js';
import BatchStock from '../models/BatchStock.js';
import Medicine from '../models/Medicine.js';
import { lockCustomerSales, postCustomerTransaction, postCompanyTransaction, settleCustomerCreditBills } from '../services/ledgerService.js';
import { addInwardStock } from '../services/stockService.js';
import { deleteCache } from '../services/cacheService.js';
import { withTransaction, withSession } from '../utils/withTransaction.js';
import { generateDocumentNumber } from '../utils/documentNumber.js';
import { RETURN_TYPES } from '../config/constants.js';

// Reasons that let returned goods re-enter sellable inventory
const RESTOCKABLE_REASONS = ['near_expiry', 'slow_moving', 'excess_stock', 'wrong_supply'];
// Reasons that must go to quarantine (never sold again)
const QUARANTINE_REASONS = ['expired', 'damaged'];

const validateReturnItems = (items) => {
  if (!Array.isArray(items) || items.length === 0) {
    return 'Return must contain at least one item';
  }
  for (const item of items) {
    if (!item.medicineId) return 'Every return item must include a medicine';
    if (!item.batchNumber || !item.batchNumber.trim()) return 'Every return item must include a batch number';
    if (!Number.isInteger(Number(item.quantityBoxes)) || Number(item.quantityBoxes) <= 0) {
      return 'Every return item must have a positive whole-box quantity';
    }
    if (!Number.isFinite(Number(item.ratePerBox)) || Number(item.ratePerBox) <= 0) return 'Every return item must have a valid rate per box';
  }
  return null;
};

export const getReturnClaims = async (req, res, next) => {
  try {
    const { returnType, customerId, companyId, status } = req.query;
    const query = {};
    if (returnType) query.returnType = returnType;
    if (customerId) query.customer = customerId;
    if (companyId) query.company = companyId;
    if (status) query.status = status;

    const {startDate,endDate}=req.query;
    if(startDate||endDate) query.claimDate=toDateFilter(startDate,endDate);
    if(req.query.exportAfter)return res.json(await exportChunk(ReturnClaim.find(query)
      .select('claimNumber claimDate creditDebitNoteNo customer company returnType totalAmount status')
      .populate('customer','storeName').populate('company','name'),req.query.exportAfter,{claimDate:-1,_id:-1}));
    if(req.query.page){
      const {skip,limit}=registerPage(req.query.page);
      const rows=await ReturnClaim.find(query).sort({claimDate:-1,_id:-1}).skip(skip).limit(limit)
        .select('claimDate claimNumber creditDebitNoteNo customer company returnType totalAmount status')
        .populate('customer','storeName').populate('company','name').lean();
      return res.json({success:true,data:rows.slice(0,50),hasMore:rows.length>50});
    }
    const returns = await ReturnClaim.find(query)
      .populate('customer', 'storeName ownerName phone routeArea')
      .populate('company', 'name code phone')
      .populate('items.medicine', 'brandName genericFormula')
      .populate('processedBy', 'name')
      .sort({ claimDate: -1 });

    res.json({ success: true, data: returns });
  } catch (error) {
    next(error);
  }
};

export const createSalesReturn = async (req, res, next) => {
  try {
    const {
      customerId,
      items, // [{ medicineId, batchNumber, expiryDate, quantityBoxes, ratePerBox, reason }]
      remarks = ''
    } = req.body;

    const validationError = validateReturnItems(items);
    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }
    if (!customerId) {
      return res.status(400).json({ success: false, message: 'Customer / medical store is required' });
    }

    const party = await Customer.findById(customerId);
    if (!party) return res.status(404).json({ success: false, message: 'Customer not found' });

    const result = await withTransaction(async (session) => {
      await lockCustomerSales(customerId, session);
      let calculatedTotal = 0;
      let profitImpact = 0;
      const processedItems = [];

      const requested = new Map();
      for (const item of items) {
        const key = item.medicineId + ':' + item.batchNumber.trim().toUpperCase();
        const running = requested.get(key) || { boxes: 0, value: 0 };
        running.boxes += Number(item.quantityBoxes);
        running.value += Number(item.quantityBoxes) * Number(item.ratePerBox);
        requested.set(key, running);
        const sales = await withSession(SalesBill.find({ cancelledAt: null, customer: customerId, 'items.medicine': item.medicineId }), session);
        const prior = await withSession(ReturnClaim.find({ customer: customerId, returnType: RETURN_TYPES.SALES_RETURN, status: { $ne: 'rejected' }, 'items.medicine': item.medicineId }), session);
        const matching = entry => String(entry.medicine) === String(item.medicineId) && entry.batchNumber === item.batchNumber.trim().toUpperCase();
        const sold = sales.flatMap(b => b.items).filter(matching);
        const returned = prior.flatMap(c => c.items).filter(matching);
        const remainingBoxes = sold.reduce((n, l) => n + l.quantityBoxes + l.bonusBoxes, 0) - returned.reduce((n, l) => n + l.quantityBoxes, 0);
        const remainingValue = sold.reduce((n, l) => n + l.lineTotal, 0) - returned.reduce((n, l) => n + l.lineTotal, 0);
        if (running.boxes > remainingBoxes || running.value > remainingValue + 0.01) throw Object.assign(new Error('Return exceeds the quantity or net amount originally sold to this customer for this batch'), { statusCode: 400 });
        const soldBoxes = sold.reduce((n, l) => n + l.quantityBoxes + l.bonusBoxes, 0);
        const unitCostBox = soldBoxes ? sold.reduce((n, l) => n + (l.quantityBoxes + l.bonusBoxes) * l.unitCostBox, 0) / soldBoxes : 0;
        const reason = item.reason || 'near_expiry';
        if (![...RESTOCKABLE_REASONS, ...QUARANTINE_REASONS].includes(reason)) {
          throw Object.assign(new Error(`Invalid return reason: ${reason}`), { statusCode: 400 });
        }

        const medicine = await withSession(Medicine.findById(item.medicineId), session);
        if (!medicine) {
          throw Object.assign(new Error(`Medicine ${item.medicineId} not found`), { statusCode: 400 });
        }

        const lineTotal = Math.round(Number(item.quantityBoxes) * Number(item.ratePerBox) * 100) / 100;
        calculatedTotal += lineTotal;
        profitImpact += (RESTOCKABLE_REASONS.includes(reason) ? Number(item.quantityBoxes) * unitCostBox : 0) - lineTotal;

        processedItems.push({
          medicine: medicine._id,
          batchNumber: item.batchNumber.trim().toUpperCase(),
          expiryDate: item.expiryDate ? new Date(item.expiryDate) : null,
          quantityBoxes: Number(item.quantityBoxes),
          ratePerBox: Number(item.ratePerBox),
          lineTotal,
          reason,
          unitCostBox
        });
      }

      const claimNumber = generateDocumentNumber('SR');
      const creditDebitNoteNo = generateDocumentNumber('CN');

      // 1. Create Return Record
      const [returnClaim] = await ReturnClaim.create([{
        claimNumber,
        returnType: RETURN_TYPES.SALES_RETURN,
        customer: customerId,
        items: processedItems,
        totalAmount: Math.round(calculatedTotal * 100) / 100,
        creditDebitNoteNo,
        profitImpact: Math.round(profitImpact * 100) / 100,
        status: 'approved',
        remarks,
        processedBy: req.user?._id
      }], session ? { session } : undefined);

      // 2. Restock usable returns; quarantine expired/damaged ones
      for (const item of processedItems) {
        const batch = await withSession(
          BatchStock.findOne({ medicine: item.medicine, batchNumber: item.batchNumber }),
          session
        );

        if (QUARANTINE_REASONS.includes(item.reason)) {
          // Damaged returned units remain on the claim, outside sellable stock.
          // Existing sound units in this batch must remain sellable.
          continue;
        }

        if (!item.expiryDate && !batch?.expiryDate) throw Object.assign(new Error('Expiry date is required for a returned batch'), { statusCode: 400 });
        if (new Date(item.expiryDate || batch.expiryDate) <= new Date()) throw Object.assign(new Error('Expired returns must use the expired reason'), { statusCode: 400 });
        // Usable return -> restore stock (find-or-create the batch)
        const medicine = await withSession(Medicine.findById(item.medicine), session);
        await addInwardStock({
          medicineId: item.medicine,
          batchNumber: item.batchNumber,
          expiryDate: item.expiryDate || (batch ? batch.expiryDate : null),
          costPriceBox: item.unitCostBox,
          tpPriceBox: batch?.tpPriceBox ?? medicine?.pricing?.tpPerBox ?? 0,
          mrpPriceBox: batch?.mrpPriceBox ?? medicine?.pricing?.mrpPerBox ?? 0,
          totalBoxes: item.quantityBoxes,
          supplierCompanyId: medicine?.company,
          purchaseBillId: batch?.purchaseBillId
        }, session);
      }

      // 3. Credit customer ledger & settle their oldest open credit bills
      await postCustomerTransaction({
        customerId,
        transactionType: 'sales_return',
        referenceNo: creditDebitNoteNo,
        debit: 0,
        credit: calculatedTotal,
        paymentMethod: 'credit_note',
        description: `Sales Return Credit Note #${creditDebitNoteNo} (${processedItems.length} items)`,
        recordedBy: req.user?._id,
        session
      });
      await settleCustomerCreditBills(customerId, calculatedTotal, session);

      await recordAudit({ actor: req.user._id, action: 'created', entity: 'return', entityId: returnClaim._id, after: returnClaim.toObject() }, session);
      return { returnClaim };
    });

    res.status(201).json({
      success: true,
      message: 'Sales return processed and customer ledger credited successfully',
      data: result.returnClaim
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    next(error);
  }
};

export const createPurchaseReturn = async (req, res, next) => {
  try {
    const {
      companyId,
      items, // [{ medicineId, batchNumber, quantityBoxes, ratePerBox, reason }]
      remarks = ''
    } = req.body;

    const validationError = validateReturnItems(items);
    if (validationError) {
      return res.status(400).json({ success: false, message: validationError });
    }
    if (!companyId) {
      return res.status(400).json({ success: false, message: 'Pharma company is required' });
    }

    const result = await withTransaction(async (session) => {
      let calculatedTotal = 0;
      const processedItems = [];

      const requested = new Map();
      for (const item of items) {
        const batchNumber = item.batchNumber.trim().toUpperCase();
        const key = item.medicineId + ':' + batchNumber;
        const running = requested.get(key) || { boxes: 0, value: 0 };
        running.boxes += Number(item.quantityBoxes);
        running.value += Number(item.quantityBoxes) * Number(item.ratePerBox);
        requested.set(key, running);
        const purchases = await withSession(PurchaseBill.find({ company: companyId, 'items.medicine': item.medicineId }), session);
        const claims = await withSession(ReturnClaim.find({ company: companyId, returnType: RETURN_TYPES.PURCHASE_RETURN, status: { $ne: 'rejected' }, 'items.medicine': item.medicineId }), session);
        const matching = line => String(line.medicine) === String(item.medicineId) && line.batchNumber === batchNumber;
        const bought = purchases.flatMap(b => b.items).filter(matching);
        const claimed = claims.flatMap(c => c.items).filter(matching);
        const availableBoxes = bought.reduce((n, l) => n + l.totalBoxes + l.bonusBoxes, 0) - claimed.reduce((n, l) => n + l.quantityBoxes, 0);
        const availableValue = bought.reduce((n, l) => n + l.lineTotal, 0) - claimed.reduce((n, l) => n + l.lineTotal, 0);
        if (running.boxes > availableBoxes || running.value > availableValue + 0.01) throw Object.assign(new Error('Claim exceeds the quantity or net amount originally purchased for this supplier and batch'), { statusCode: 400 });
        const medicine = await withSession(Medicine.findById(item.medicineId), session);
        if (!medicine) {
          throw Object.assign(new Error(`Medicine ${item.medicineId} not found`), { statusCode: 400 });
        }

        const lineTotal = Math.round(Number(item.quantityBoxes) * Number(item.ratePerBox) * 100) / 100;
        calculatedTotal += lineTotal;

        processedItems.push({
          medicine: medicine._id,
          batchNumber: item.batchNumber.trim().toUpperCase(),
          quantityBoxes: Number(item.quantityBoxes),
          ratePerBox: Number(item.ratePerBox),
          lineTotal,
          reason: item.reason || 'expired'
        });
      }

      const claimNumber = generateDocumentNumber('PR');
      const creditDebitNoteNo = generateDocumentNumber('DN');

      // 1. Create Return Claim Record
      const [returnClaim] = await ReturnClaim.create([{
        claimNumber,
        returnType: RETURN_TYPES.PURCHASE_RETURN,
        company: companyId,
        items: processedItems,
        totalAmount: Math.round(calculatedTotal * 100) / 100,
        creditDebitNoteNo,
        status: 'claimed',
        remarks,
        processedBy: req.user?._id
      }], session ? { session } : undefined);

      // 2. Deduct physical stock claimed back from the pharma company
      for (const item of processedItems) {
        const batch = await withSession(
          BatchStock.findOne({ medicine: item.medicine, batchNumber: item.batchNumber }),
          session
        );
        if (!batch) {
          throw Object.assign(
            new Error(`Batch ${item.batchNumber} not found in stock for expiry claim`),
            { statusCode: 400 }
          );
        }
        if (String(batch.supplierCompany) !== String(companyId)) throw Object.assign(new Error('Batch does not belong to the selected supplier'), { statusCode: 400 });
        if (batch.totalBoxesAvailable < item.quantityBoxes) {
          throw Object.assign(
            new Error(`Batch ${item.batchNumber} has only ${batch.totalBoxesAvailable} boxes available - cannot claim ${item.quantityBoxes}`),
            { statusCode: 400 }
          );
        }
        profitImpact += item.lineTotal - item.quantityBoxes * batch.costPriceBox;
        batch.totalBoxesAvailable -= item.quantityBoxes;
        await batch.save(session ? { session } : {});
        await deleteCache(`batches:${item.medicine}`);
        await deleteCache('medicines:*');
      }

      returnClaim.profitImpact = Math.round(profitImpact * 100) / 100;
      await returnClaim.save({ session });

      // 3. Debit company ledger (reduces what we owe the manufacturer)
      await postCompanyTransaction({
        companyId,
        transactionType: 'purchase_return',
        referenceNo: creditDebitNoteNo,
        debit: calculatedTotal,
        credit: 0,
        paymentMethod: 'debit_note',
        description: `Purchase Expiry Claim Debit Note #${creditDebitNoteNo} sent to manufacturer`,
        recordedBy: req.user?._id,
        session
      });

      await recordAudit({ actor: req.user._id, action: 'created', entity: 'return', entityId: returnClaim._id, after: returnClaim.toObject() }, session);
      return { returnClaim };
    });

    res.status(201).json({
      success: true,
      message: 'Purchase expiry claim recorded and company ledger updated',
      data: result.returnClaim
    });
  } catch (error) {
    if (error.statusCode) {
      return res.status(error.statusCode).json({ success: false, message: error.message });
    }
    next(error);
  }
};
