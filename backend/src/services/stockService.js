import BatchStock from '../models/BatchStock.js';
import Medicine from '../models/Medicine.js';
import { deleteCache } from './cacheService.js';
import { withSession } from '../utils/withTransaction.js';

/**
 * Inward Batch Stock from Purchase Bill (whole boxes)
 */
export const addInwardStock = async ({
  medicineId,
  batchNumber,
  expiryDate,
  costPriceBox,
  tpPriceBox,
  mrpPriceBox,
  totalBoxes,
  supplierCompanyId,
  purchaseBillId,
  warehouseRack = 'A-1'
}, session = null) => {
  let batch = await withSession(
    BatchStock.findOne({
      medicine: medicineId,
      batchNumber: batchNumber.trim().toUpperCase()
    }),
    session
  );

  const saveOptions = session ? { session } : {};

  if (batch) {
    batch.totalBoxesAvailable += totalBoxes;
    batch.totalBoxesInward += totalBoxes;
    batch.costPriceBox = costPriceBox;
    batch.tpPriceBox = tpPriceBox;
    batch.mrpPriceBox = mrpPriceBox;
    batch.expiryDate = expiryDate;
    batch.isDamaged = false;
    await batch.save(saveOptions);
  } else {
    [batch] = await BatchStock.create([{
      medicine: medicineId,
      batchNumber: batchNumber.trim().toUpperCase(),
      expiryDate,
      costPriceBox,
      tpPriceBox,
      mrpPriceBox,
      totalBoxesAvailable: totalBoxes,
      totalBoxesInward: totalBoxes,
      supplierCompany: supplierCompanyId,
      purchaseBillId,
      warehouseRack
    }], session ? { session } : undefined);
  }

  // Invalidate cache
  await deleteCache('medicines:*');
  await deleteCache(`batches:${medicineId}`);
  return batch;
};

/**
 * Deduct Stock for Sales Bill Items (whole boxes)
 */
export const deductSalesStock = async (batchStockId, boxesToDeduct, session = null) => {
  const batch = await withSession(BatchStock.findById(batchStockId), session);
  if (!batch) {
    throw new Error('Batch not found during stock deduction');
  }

  if (batch.totalBoxesAvailable < boxesToDeduct) {
    throw new Error(`Insufficient stock in batch ${batch.batchNumber}. Available: ${batch.totalBoxesAvailable} boxes`);
  }

  batch.totalBoxesAvailable -= boxesToDeduct;
  await batch.save(session ? { session } : {});

  await deleteCache(`batches:${batch.medicine}`);
  await deleteCache('medicines:*');
  return batch;
};

/**
 * Adjust Damaged or Leaked Stock (whole boxes)
 */
export const recordDamagedStock = async (batchStockId, damagedBoxes, reason = 'Leakage/Breakage', session = null) => {
  const batch = await withSession(BatchStock.findById(batchStockId), session);
  if (!batch) {
    throw new Error('Batch not found');
  }

  if (batch.totalBoxesAvailable < damagedBoxes) {
    throw new Error(`Cannot damage more boxes than available (${batch.totalBoxesAvailable})`);
  }

  batch.totalBoxesAvailable -= damagedBoxes;
  await batch.save(session ? { session } : {});

  await deleteCache(`batches:${batch.medicine}`);
  await deleteCache('medicines:*');
  return { batch, lossAmount: damagedBoxes * batch.costPriceBox };
};

/**
 * Check Medicines below Reorder Level (sellable boxes only)
 */
export const getLowStockMedicines = async () => {
  const medicines = await Medicine.find({ isActive: true }).populate('company');
  const lowStockList = [];

  for (const med of medicines) {
    const batches = await BatchStock.find({
      medicine: med._id,
      totalBoxesAvailable: { $gt: 0 },
      isDamaged: false,
      expiryDate: { $gt: new Date() }
    });
    const currentStockBoxes = batches.reduce((sum, b) => sum + b.totalBoxesAvailable, 0);

    if (currentStockBoxes <= med.reorderLevelBoxes) {
      lowStockList.push({
        medicine: med,
        currentStockBoxes,
        reorderLevelBoxes: med.reorderLevelBoxes,
        deficitBoxes: med.reorderLevelBoxes - currentStockBoxes,
        status: currentStockBoxes === 0 ? 'OUT_OF_STOCK' : 'LOW_STOCK'
      });
    }
  }

  return lowStockList;
};
