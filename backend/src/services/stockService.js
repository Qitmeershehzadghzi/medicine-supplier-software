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
    batch.costPriceBox = ((batch.totalBoxesAvailable - totalBoxes) * batch.costPriceBox + totalBoxes * costPriceBox) / batch.totalBoxesAvailable;
    batch.tpPriceBox = tpPriceBox;
    batch.mrpPriceBox = mrpPriceBox;
    if (new Date(batch.expiryDate).getTime() !== new Date(expiryDate).getTime()) throw Object.assign(new Error('Existing batch has a different expiry date'), { statusCode: 400 });
    if (batch.isDamaged) throw Object.assign(new Error('Quarantined batch cannot receive sellable stock'), { statusCode: 400 });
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
  if (!Number.isSafeInteger(boxesToDeduct) || boxesToDeduct <= 0) throw new Error('Invalid stock deduction');
  const batch = await BatchStock.findOneAndUpdate({
    _id: batchStockId, totalBoxesAvailable: { $gte: boxesToDeduct },
    isDamaged: false, expiryDate: { $gt: new Date() }
  }, { $inc: { totalBoxesAvailable: -boxesToDeduct } }, { returnDocument: 'after', ...(session ? { session } : {}) });
  if (!batch) throw Object.assign(new Error('Insufficient, expired or damaged stock; refresh and retry'), { statusCode: 400 });

  // Transaction callers invalidate shared reads after commit.
  if (!session) await invalidateSalesStock();
  return batch;
};

export async function invalidateSalesStock() {
  await Promise.all(['batches:*', 'medicines:*', 'customers:*'].map(deleteCache));
}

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
 * Get sellable totals for a catalog in one query.
 */
export async function getSellableStockCounts(medicineIds) {
  if (!medicineIds.length) return new Map();
  const totals = await BatchStock.aggregate([
    { $match: { medicine: { $in: medicineIds }, totalBoxesAvailable: { $gt: 0 },
      isDamaged: false, expiryDate: { $gt: new Date() } } },
    { $group: { _id: '$medicine', totalStockBoxes: { $sum: '$totalBoxesAvailable' }, activeBatchesCount: { $sum: 1 } } }
  ]);
  return new Map(totals.map(row => [String(row._id), row]));
}

export const getLowStockMedicines = async () => {
  const medicines = await Medicine.find({ isActive: true }).populate('company');
  const totals = await getSellableStockCounts(medicines.map(medicine => medicine._id));
  const lowStockList = [];

  for (const med of medicines) {
    const currentStockBoxes = totals.get(String(med._id))?.totalStockBoxes ?? 0;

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
