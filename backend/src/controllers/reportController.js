import { profitTotals } from '../utils/reportTotals.js';
import { textFilter,toDateFilter } from '../utils/reportRange.js';
import ReturnClaim from '../models/ReturnClaim.js';
import StockAdjustment from '../models/StockAdjustment.js';
import { financialSummary } from '../utils/financialSummary.js';
import SalesBill from '../models/SalesBill.js';
import BatchStock from '../models/BatchStock.js';
import Medicine from '../models/Medicine.js';
import Customer from '../models/Customer.js';
import Company from '../models/Company.js';
import Expense from '../models/Expense.js';

export const getDashboardSummary = async (req, res, next) => {
  try {
    const day = new Date(Date.now()+5*3600000).toISOString().slice(0,10);
    const today = toDateFilter(day,day);

    const now = new Date();
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const balanceTotal = model => model.aggregate([
      { $match: { isActive: true, currentBalance: { $gt: 0 } } },
      { $group: { _id: null, total: { $sum: '$currentBalance' } } }
    ]);
    const sellable={$and:[{$eq:['$isDamaged',false]},{$gt:['$expiryDate',now]}]};
    const [[sales], [customers], [companies], [inventory], [expenses]] = await Promise.all([
      SalesBill.aggregate([
        { $match: { cancelledAt: null, invoiceDate: today } },
        { $group: { _id: null, amount: { $sum: '$netAmount' }, profit: { $sum: '$totalProfit' }, count: { $sum: 1 } } }
      ]),
      balanceTotal(Customer),
      balanceTotal(Company),
      BatchStock.aggregate([
        {$match:{totalBoxesAvailable:{$gt:0}}},
        {$group:{_id:null,
          value:{$sum:{$cond:[sellable,{$multiply:['$totalBoxesAvailable','$costPriceBox']},0]}},
          boxes:{$sum:{$cond:[sellable,'$totalBoxesAvailable',0]}},
          near:{$sum:{$cond:[{$and:[{$gt:['$expiryDate',now]},{$lte:['$expiryDate',in30Days]}]},1,0]}},
          expired:{$sum:{$cond:[{$and:[{$eq:[{$type:'$expiryDate'},'date']},{$lte:['$expiryDate',now]}]},1,0]}}
        }}
      ]),
      Expense.aggregate([{ $match: { date: today } }, { $group: { _id: null, total: { $sum: '$amount' } } }])
    ]);

    res.json({
      success: true,
      data: {
        todaySales: sales?.amount ?? 0,
        todayProfit: sales?.profit ?? 0,
        todayInvoicesCount: sales?.count ?? 0,
        todayExpenses: expenses?.total ?? 0,
        totalReceivables: customers?.total ?? 0,
        totalPayables: companies?.total ?? 0,
        totalInventoryValue: inventory?.value ?? 0,
        totalInventoryBoxes: inventory?.boxes ?? 0,
        nearExpiryCount:inventory?.near??0,
        expiredCount:inventory?.expired??0
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getDailySalesReport = async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;
    const dateFilter = startDate || endDate ? toDateFilter(startDate, endDate) : null;
    if (dateFilter && Object.values(dateFilter).some(d => !Number.isFinite(d.getTime()))) return res.status(400).json({ success: false, message: 'Invalid report dates' });

    if(req.query.view==='summary'){
      const financials=await profitTotals(dateFilter);
      return res.json({success:true,data:{summary:{financials}}});
    }
    const query = { cancelledAt: null };
    if (startDate || endDate) query.invoiceDate = toDateFilter(startDate, endDate);

    const sales = await SalesBill.find(query)
      .populate('customer', 'storeName routeArea')
      .populate('biller', 'name')
      .sort({ invoiceDate: -1 });

    const totalGross = sales.reduce((sum, s) => sum + s.grossAmount, 0);
    const totalDiscount = sales.reduce((sum, s) => sum + s.totalDiscountAmount, 0);
    const totalNet = sales.reduce((sum, s) => sum + s.netAmount, 0);
    const totalProfit = sales.reduce((sum, s) => sum + (s.totalProfit || 0), 0);
    const [returns, expenses, adjustments] = await Promise.all([
      ReturnClaim.find({ status: { $nin: ['draft', 'rejected'] }, ...(dateFilter ? { claimDate: dateFilter } : {}) }),
      Expense.find(dateFilter ? { date: dateFilter } : {}),
      StockAdjustment.find(dateFilter ? { createdAt: dateFilter } : {})
    ]);
    const financials = financialSummary(sales, returns, expenses, adjustments);
    const profitMargin = totalNet > 0 ? ((totalProfit / totalNet) * 100).toFixed(2) : 0;

    res.json({
      success: true,
      data: {
        summary: {
          financials,
          totalBills: sales.length,
          totalGross,
          totalDiscount,
          totalNet,
          totalProfit,
          profitMargin: `${profitMargin}%`
        },
        bills: sales
      }
    });
  } catch (error) {
    next(error);
  }
};

export const getFastSlowMovingReport = async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;
    const matchStage = { cancelledAt: null };
    if (startDate || endDate) matchStage.invoiceDate = toDateFilter(startDate, endDate);

    const filter={isActive:true};
    if(req.query.medicine){
      const rx=textFilter(req.query.medicine);
      filter.$or=[{brandName:rx},{genericFormula:rx}];
      matchStage['items.medicine']={$in:await Medicine.distinct('_id',filter)};
    }
    // Aggregate sales item quantities per medicine
    const pipeline = [
      ...(Object.keys(matchStage).length ? [{ $match: matchStage }] : []),
      { $unwind: '$items' },
      ...(filter.$or?[{$match:{'items.medicine':matchStage['items.medicine']}}]:[]),
      {
        $group: {
          _id: '$items.medicine',
          totalBoxesSold: { $sum: '$items.quantityBoxes' },
          totalRevenue: { $sum: '$items.lineTotal' },
          ordersCount: { $sum: 1 }
        }
      },
      { $sort: { totalBoxesSold: -1, totalRevenue: -1 } }
    ];

    const [salesAgg,allMedicines] = await Promise.all([
      SalesBill.aggregate(pipeline),
      Medicine.find(filter).select('brandName genericFormula strength company').populate('company','name').lean()
    ]);
    const soldMedicineIds = salesAgg.map(s => s._id?.toString()).filter(Boolean);
    const soldMeds = soldMedicineIds.length
      ? allMedicines
      : [];
    const medById = new Map(soldMeds.map(m => [m._id.toString(), m]));

    const fastMoving = salesAgg
      .filter(s => medById.has(s._id.toString()))
      .slice(0, 10)
      .map(s => ({
        medicine: medById.get(s._id.toString()),
        totalBoxesSold: s.totalBoxesSold,
        totalRevenue: s.totalRevenue,
        ordersCount: s.ordersCount
      }));

    // Medicines with zero sales in the period -> slow moving radar

    const soldSet = new Set(soldMedicineIds);
    const slowMoving = allMedicines
      .filter(m => !soldSet.has(m._id.toString()))
      .slice(0, 10);

    res.json({
      success: true,
      data: {
        fastMoving,
        slowMoving
      }
    });
  } catch (error) {
    next(error);
  }
};
