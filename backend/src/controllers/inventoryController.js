import {exportChunk} from '../utils/reportRange.js';
import {registerPage, textFilter, toDateFilter} from '../utils/reportRange.js';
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
      Medicine.find().select('brandName genericFormula strength company pricing isActive reorderLevelBoxes storageLocation')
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
    if (req.query.supplier) query.supplierCompany=req.query.supplier;

    const now = new Date();
    const month = new Date(+now+30*86400000), quarter = new Date(+now+90*86400000);
    const {startDate,endDate,page,exportAfter}=req.query;
    const window = toDateFilter(startDate,endDate);
    if(startDate||endDate) query.expiryDate=window;
    const base={...query};
    if(search){
      const rx=textFilter(search);
      const meds=await Medicine.find({$or:[{brandName:rx},{genericFormula:rx},{strength:rx}]}).distinct('_id');
      query.$or=[{batchNumber:rx},{medicine:{$in:meds}}];
      if(page||exportAfter) query.$or.push({warehouseRack:rx});
    }
    const ranges={expired:{$lte:now},near_30_days:{$gt:now,$lte:month},near_90_days:{$gt:month,$lte:quarter},valid:{$gt:quarter}};
    if(status==='damaged') query.isDamaged=true;
    else if(status && status!=='all'){
      if(!Object.hasOwn(ranges,status)) return res.status(400).json({message:'Invalid batch status'});
      query.$and=[{expiryDate:ranges[status]}];
      if(page||exportAfter)query.isDamaged={$ne:true};
    }
    const cursor=BatchStock.find(query).sort({expiryDate:1,_id:1}).lean();
    if(exportAfter) return res.json(await exportChunk(cursor.select('batchNumber expiryDate totalBoxesAvailable costPriceBox tpPriceBox warehouseRack'),exportAfter,{expiryDate:1,_id:1}));
    if(page){
      const {skip,limit}=registerPage(page);
      cursor.skip(skip).limit(limit).populate('medicine','brandName strength');
    }else cursor.populate({path:'medicine',populate:{path:'company',select:'name code'}}).populate('supplierCompany','name code');
    const [batches,expired,near]=await Promise.all([cursor,
      page && BatchStock.countDocuments({...base,$and:[{expiryDate:ranges.expired}]}),
      page && BatchStock.countDocuments({...base,$and:[{expiryDate:ranges.near_30_days}]})
    ]);
    const enriched = batches.map(b => {
      const diffDays = Math.ceil((new Date(b.expiryDate) - now) / (1000 * 60 * 60 * 24));
      let expiryStatus = 'valid';
      if (diffDays <= 0) expiryStatus = 'expired';
      else if (diffDays <= 30) expiryStatus = 'near_30_days';
      else if (diffDays <= 90) expiryStatus = 'near_90_days';

      return {
        ...b,
        daysToExpiry: diffDays,
        expiryStatus
      };
    });

    res.json({success:true,data:page?enriched.slice(0,50):enriched,
      ...(page?{hasMore:batches.length>50,summary:{expired,near}}:{})});
  } catch (error) {
    next(error);
  }
};

export const getExpiryAlerts = async (req, res, next) => {
  try {
    const now = new Date();
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const in90Days = new Date(now.getTime() + 90 * 24 * 60 * 60 * 1000);

    if(req.query.exportAfter){
      const expiryDate=req.query.startDate||req.query.endDate?toDateFilter(req.query.startDate,req.query.endDate):{$lte:in90Days};
      return res.json(await exportChunk(BatchStock.find({totalBoxesAvailable:{$gt:0},expiryDate})
        .select('medicine batchNumber expiryDate totalBoxesAvailable').populate('medicine','brandName'),req.query.exportAfter,{expiryDate:1,_id:1}));
    }
    if(req.query.page){
      const {skip,limit}=registerPage(req.query.page);
      const {startDate,endDate}=req.query;
      const range=startDate||endDate?toDateFilter(startDate,endDate):{$lte:in90Days};
      const rows=await BatchStock.find({totalBoxesAvailable:{$gt:0},expiryDate:range})
        .select('medicine batchNumber expiryDate totalBoxesAvailable').populate('medicine','brandName')
        .sort({expiryDate:1,_id:1}).skip(skip).limit(limit).lean();
      const data={expired:[],near30Days:[],near90Days:[],later:[],hasMore:rows.length>50};
      for(const row of rows.slice(0,50)){
        const key=row.expiryDate<=now?'expired':row.expiryDate<=in30Days?'near30Days':row.expiryDate<=in90Days?'near90Days':'later';
        data[key].push(row);
      }
      return res.json({success:true,data});
    }
    const batches = await BatchStock.find({
      totalBoxesAvailable: { $gt: 0 },
      expiryDate: { ...toDateFilter(req.query.startDate,req.query.endDate), $lte: in90Days }
    }).populate('medicine supplierCompany').sort({ expiryDate: 1 }).lean();
    const expiredBatches = [];
    const near30DaysBatches = [];
    const near90DaysBatches = [];
    for (const batch of batches) {
      if (batch.expiryDate <= now) expiredBatches.push(batch);
      else if (batch.expiryDate <= in30Days) near30DaysBatches.push(batch);
      else near90DaysBatches.push(batch);
    }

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
