import { recordAudit } from '../services/auditService.js';
import StockAdjustment from '../models/StockAdjustment.js';
import { withTransaction } from '../utils/withTransaction.js';
import BatchStock from '../models/BatchStock.js';
import Medicine from '../models/Medicine.js';
import { recordDamagedStock, getLowStockMedicines } from '../services/stockService.js';

export const getInventorySummary = async (_req, res, next) => {
  try {
    const now = new Date();
    const [medicines, balances] = await Promise.all([
      Medicine.find().select('brandName genericFormula strength company pricing isActive')
        .populate('company', 'name code isActive').sort({ brandName: 1, strength: 1 }).lean(),
      BatchStock.aggregate([
        { $match: { totalBoxesAvailable: { $gt: 0 } } },
        {
          $group: {
            _id: '$medicine',
            onHand: { $sum: '$totalBoxesAvailable' },
            sellable: {
              $sum: { $cond: [
                { $and: [{ $eq: ['$isDamaged', false] }, { $gt: ['$expiryDate', now] }] },
                '$totalBoxesAvailable', 0
              ] }
            }
          }
        }
      ])
    ]);
    const stockByMedicine = new Map(balances.map(balance => [String(balance._id), balance]));
    const data = [];
    for (const medicine of medicines) {
      const balance = stockByMedicine.get(String(medicine._id));
      if (!medicine.isActive && !balance) continue;
      data.push({
        ...medicine,
        onHand: balance?.onHand ?? 0,
        sellable: medicine.isActive ? balance?.sellable ?? 0 : 0
      });
    }
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};

export const getInventoryBatches = async (req, res, next) => {
  try {
    const { medicineId, search, status, rack } = req.query;
    const query = req.query.includeEmpty === 'true' ? {} : { totalBoxesAvailable: { $gt: 0 } };

    if (medicineId) query.medicine = medicineId;
    if (rack) query.warehouseRack = rack;

    let batches = await BatchStock.find(query)
      .populate({
        path: 'medicine',
        populate: { path: 'company', select: 'name code' }
      })
      .populate('supplierCompany', 'name code')
      .sort({ expiryDate: 1 });

    const now = new Date();
    const enriched = batches.map(b => {
      const diffDays = Math.ceil((new Date(b.expiryDate) - now) / (1000 * 60 * 60 * 24));
      let expiryStatus = 'valid';
      if (diffDays <= 0) expiryStatus = 'expired';
      else if (diffDays <= 30) expiryStatus = 'near_30_days';
      else if (diffDays <= 90) expiryStatus = 'near_90_days';

      return {
        ...b.toObject(),
        daysToExpiry: diffDays,
        expiryStatus
      };
    });

    // Filter by search or status if requested
    let result = enriched;
    if (search) {
      const s = search.toLowerCase();
      result = result.filter(b => 
        b.medicine?.brandName?.toLowerCase().includes(s) ||
        b.medicine?.genericFormula?.toLowerCase().includes(s) ||
        b.batchNumber.toLowerCase().includes(s)
      );
    }

    if (status) {
      result = result.filter(b => b.expiryStatus === status);
    }

    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
};

export const getExpiryAlerts = async (req, res, next) => {
  try {
    const now = new Date();
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const in90Days = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);

    const expiredBatches = await BatchStock.find({
      totalBoxesAvailable: { $gt: 0 },
      expiryDate: { $lte: now }
    }).populate('medicine supplierCompany').sort({ expiryDate: 1 });

    const near30DaysBatches = await BatchStock.find({
      totalBoxesAvailable: { $gt: 0 },
      expiryDate: { $gt: now, $lte: in30Days }
    }).populate('medicine supplierCompany').sort({ expiryDate: 1 });

    const near90DaysBatches = await BatchStock.find({
      totalBoxesAvailable: { $gt: 0 },
      expiryDate: { $gt: in30Days, $lte: in90Days }
    }).populate('medicine supplierCompany').sort({ expiryDate: 1 });

    // Calculate estimated total value at risk
    const calcValue = (list) => list.reduce((sum, b) => sum + (b.totalBoxesAvailable * b.costPriceBox), 0);

    res.json({
      success: true,
      data: {
        summary: {
          expiredCount: expiredBatches.length,
          expiredValue: calcValue(expiredBatches),
          near30Count: near30DaysBatches.length,
          near30Value: calcValue(near30DaysBatches),
          near90Count: near90DaysBatches.length,
          near90Value: calcValue(near90DaysBatches)
        },
        expired: expiredBatches,
        near30Days: near30DaysBatches,
        near90Days: near90DaysBatches
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getReorderAlerts = async (req, res, next) => {
  try {
    const lowStock = await getLowStockMedicines();
    res.json({ success: true, data: lowStock });
  } catch (error) {
    next(error);
  }
};

export const adjustDamagedStock = async (req, res, next) => {
  try {
    const { batchStockId, damagedBoxes, reason } = req.body;

    if (!batchStockId || !damagedBoxes || Number(damagedBoxes) <= 0 || !Number.isInteger(Number(damagedBoxes))) {
      return res.status(400).json({ success: false, message: 'Please provide valid batch ID and damaged whole boxes' });
    }

    const { batch, lossAmount } = await withTransaction(async session => {
      const before = await BatchStock.findById(batchStockId).session(session).lean();
      const result = await recordDamagedStock(batchStockId, Number(damagedBoxes), reason, session);
      await StockAdjustment.create([{ batchStock: batchStockId, medicine: result.batch.medicine, boxes: Number(damagedBoxes), lossAmount: result.lossAmount, reason: reason || 'Damage / leakage', recordedBy: req.user._id }], { session });
      await recordAudit({ actor: req.user._id, action: 'edited', entity: 'batch', entityId: batchStockId, reason, before, after: result.batch.toObject() }, session);
      return result;
    });

    res.json({
      success: true,
      message: `Stock adjusted. Deducted ${damagedBoxes} damaged box(es) (Loss: Rs. ${lossAmount.toFixed(2)})`,
      data: { batch, lossAmount }
    });
  } catch (error) {
    next(error);
  }
};
