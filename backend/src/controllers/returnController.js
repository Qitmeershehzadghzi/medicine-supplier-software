import ReturnClaim from '../models/ReturnClaim.js';
import BatchStock from '../models/BatchStock.js';
import Medicine from '../models/Medicine.js';
import { postCustomerTransaction, postCompanyTransaction, settleCustomerCreditBills } from '../services/ledgerService.js';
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
  if (!items || items.length === 0) {
    return 'Return must contain at least one item';
  }
  for (const item of items) {
    if (!item.medicineId) return 'Every return item must include a medicine';
    if (!item.batchNumber || !item.batchNumber.trim()) return 'Every return item must include a batch number';
    if (!Number.isInteger(Number(item.quantityBoxes)) || Number(item.quantityBoxes) <= 0) {
      return 'Every return item must have a positive whole-box quantity';
    }
    if (!Number(item.ratePerBox) || Number(item.ratePerBox) < 0) return 'Every return item must have a valid rate per box';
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

    const result = await withTransaction(async (session) => {
      let calculatedTotal = 0;
      const processedItems = [];

      for (const item of items) {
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

        processedItems.push({
          medicine: medicine._id,
          batchNumber: item.batchNumber.trim().toUpperCase(),
          expiryDate: item.expiryDate ? new Date(item.expiryDate) : null,
          quantityBoxes: Number(item.quantityBoxes),
          ratePerBox: Number(item.ratePerBox),
          lineTotal,
          reason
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
          // Expired/damaged -> quarantine: never return to sellable inventory.
          if (batch && !batch.isDamaged) {
            batch.isDamaged = true;
            await batch.save(session ? { session } : {});
          }
          continue;
        }

        // Usable return -> restore stock (find-or-create the batch)
        const medicine = await withSession(Medicine.findById(item.medicine), session);
        await addInwardStock({
          medicineId: item.medicine,
          batchNumber: item.batchNumber,
          expiryDate: item.expiryDate || (batch ? batch.expiryDate : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000)),
          costPriceBox: batch?.costPriceBox ?? medicine?.pricing?.costPerBox ?? 0,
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

      for (const item of items) {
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
        if (batch.totalBoxesAvailable < item.quantityBoxes) {
          throw Object.assign(
            new Error(`Batch ${item.batchNumber} has only ${batch.totalBoxesAvailable} boxes available - cannot claim ${item.quantityBoxes}`),
            { statusCode: 400 }
          );
        }
        batch.totalBoxesAvailable -= item.quantityBoxes;
        await batch.save(session ? { session } : {});
        await deleteCache(`batches:${item.medicine}`);
        await deleteCache('medicines:*');
      }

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
