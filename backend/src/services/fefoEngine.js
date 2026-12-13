import BatchStock from '../models/BatchStock.js';
import { withSession } from '../utils/withTransaction.js';

const isValidSaleableBatch = (batch) => {
  if (!batch) return { valid: false, error: 'Selected batch not found' };
  if (batch.isDamaged) {
    return { valid: false, error: `Batch ${batch.batchNumber} is damaged/quarantined and cannot be sold` };
  }
  if (!batch.expiryDate || new Date(batch.expiryDate) <= new Date()) {
    return { valid: false, error: `Batch ${batch.batchNumber} has already expired and cannot be sold` };
  }
  return { valid: true };
};

/**
 * FEFO (First Expired, First Out) Engine
 * Finds sellable (non-expired, non-damaged) active stock batches for a given
 * medicine sorted by nearest expiry date and allocates the requested whole
 * boxes across batches automatically.
 *
 * @param {string} medicineId
 * @param {number} requestedBoxes
 * @param {string|null} manualBatchId - when the biller overrides FEFO with one batch
 * @param {object|null} session - optional mongoose session (transactions)
 */
export const allocateBatchesFEFO = async (medicineId, requestedBoxes, manualBatchId = null, session = null, pool = null) => {
  if (!Number.isSafeInteger(requestedBoxes) || requestedBoxes <= 0) throw Object.assign(new Error('Requested boxes must be a positive whole number'), { statusCode: 400 });
  if (manualBatchId) {
    // If biller explicitly selected a specific batch
    const batch = await withSession(BatchStock.findById(manualBatchId), session);
    if (batch && String(batch.medicine) !== String(medicineId)) throw Object.assign(new Error('Selected batch belongs to a different medicine'), { statusCode: 400 });
    const check = isValidSaleableBatch(batch);
    if (!check.valid) {
      throw new Error(check.error);
    }
    if (batch.totalBoxesAvailable < requestedBoxes) {
      throw new Error(`Insufficient stock in batch ${batch.batchNumber}. Available: ${batch.totalBoxesAvailable} boxes, Requested: ${requestedBoxes}`);
    }
    return [{
      batchStockId: batch._id,
      batchNumber: batch.batchNumber,
      expiryDate: batch.expiryDate,
      costPriceBox: batch.costPriceBox,
      tpPriceBox: batch.tpPriceBox,
      mrpPriceBox: batch.mrpPriceBox,
      allocatedBoxes: requestedBoxes
    }];
  }

  // Auto FEFO Allocation - ONLY sellable batches (never expired or damaged/quarantined)
  const availableBatches = pool ? pool.filter(b=>b.totalBoxesAvailable>0 && b.expiryDate>new Date()) : await withSession(
    BatchStock.find({
      medicine: medicineId,
      totalBoxesAvailable: { $gt: 0 },
      isDamaged: false,
      expiryDate: { $gt: new Date() } // never sell expired stock
    }).sort({ expiryDate: 1 }), // Earliest expiring first
    session
  );

  const totalAvailable = availableBatches.reduce((acc, b) => acc + b.totalBoxesAvailable, 0);
  if (totalAvailable < requestedBoxes) {
    throw new Error(`Insufficient total stock. Available: ${totalAvailable} boxes, Requested: ${requestedBoxes} boxes`);
  }

  let boxesNeeded = requestedBoxes;
  const allocations = [];

  for (const batch of availableBatches) {
    if (boxesNeeded <= 0) break;

    const takeBoxes = Math.min(batch.totalBoxesAvailable, boxesNeeded);
    allocations.push({
      batchStockId: batch._id,
      batchNumber: batch.batchNumber,
      expiryDate: batch.expiryDate,
      costPriceBox: batch.costPriceBox,
      tpPriceBox: batch.tpPriceBox,
      mrpPriceBox: batch.mrpPriceBox,
      allocatedBoxes: takeBoxes
    });

    if(pool) batch.totalBoxesAvailable -= takeBoxes;
    boxesNeeded -= takeBoxes;
  }

  return allocations;
};

/**
 * Get active SELLABLE batches for a medicine with FEFO sequence and expiry
 * status tag. Expired or damaged/quarantined batches are excluded because they
 * must never appear as sellable options in the billing terminal.
 */
export const getActiveBatchesWithExpiryInfo = async (medicineId) => {
  const batches = await BatchStock.find({
    medicine: medicineId,
    totalBoxesAvailable: { $gt: 0 },
    isDamaged: false,
    expiryDate: { $gt: new Date() }
  }).sort({ expiryDate: 1 });

  const now = new Date();
  return batches.map(b => {
    const diffDays = Math.ceil((new Date(b.expiryDate) - now) / (1000 * 60 * 60 * 24));
    let expiryStatus = 'valid';
    if (diffDays <= 30) expiryStatus = 'near_30_days';
    else if (diffDays <= 90) expiryStatus = 'near_90_days';

    return {
      ...b.toObject(),
      daysToExpiry: diffDays,
      expiryStatus
    };
  });
};
