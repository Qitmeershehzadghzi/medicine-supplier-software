import ReturnClaim from '../models/ReturnClaim.js';
import StockAdjustment from '../models/StockAdjustment.js';
import { financialSummary } from '../utils/financialSummary.js';
import SalesBill from '../models/SalesBill.js';
import BatchStock from '../models/BatchStock.js';
import Medicine from '../models/Medicine.js';
import Customer from '../models/Customer.js';
import Company from '../models/Company.js';
import Expense from '../models/Expense.js';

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

export const getDashboardSummary = async (req, res, next) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // 1. Today's sales
    const todayBills = await SalesBill.find({ cancelledAt: null, invoiceDate: { $gte: today } });
    const todaySales = todayBills.reduce((sum, b) => sum + b.netAmount, 0);
    const todayProfit = todayBills.reduce((sum, b) => sum + (b.totalProfit || 0), 0);
    const todayInvoicesCount = todayBills.length;

    // 2. Receivables & Payables
    const customers = await Customer.find({ isActive: true });
    const totalReceivables = customers.reduce((sum, c) => sum + Math.max(0, c.currentBalance || 0), 0);

    const companies = await Company.find({ isActive: true });
    const totalPayables = companies.reduce((sum, c) => sum + Math.max(0, c.currentBalance || 0), 0);

    // 3. Total Active Inventory Value (sellable stock only: not expired / damaged)
    const batches = await BatchStock.find({
      totalBoxesAvailable: { $gt: 0 },
      isDamaged: false,
      expiryDate: { $gt: new Date() }
    });
    const totalInventoryValue = batches.reduce((sum, b) => sum + (b.totalBoxesAvailable * b.costPriceBox), 0);
    const totalInventoryBoxes = batches.reduce((sum, b) => sum + b.totalBoxesAvailable, 0);

    // 4. Expiry / Low stock counters
    const now = new Date();
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const nearExpiryCount = await BatchStock.countDocuments({
      totalBoxesAvailable: { $gt: 0 },
      expiryDate: { $gt: now, $lte: in30Days }
    });
    const expiredCount = await BatchStock.countDocuments({
      totalBoxesAvailable: { $gt: 0 },
      expiryDate: { $lte: now }
    });

    // 5. Today's Expenses
    const todayExpensesList = await Expense.find({ date: { $gte: today } });
    const todayExpenses = todayExpensesList.reduce((sum, e) => sum + e.amount, 0);

    res.json({
      success: true,
      data: {
        todaySales,
        todayProfit,
        todayInvoicesCount,
        todayExpenses,
        totalReceivables,
        totalPayables,
        totalInventoryValue,
        totalInventoryBoxes,
        nearExpiryCount,
        expiredCount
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

    // Aggregate sales item quantities per medicine
    const pipeline = [
      ...(Object.keys(matchStage).length ? [{ $match: matchStage }] : []),
      { $unwind: '$items' },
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

    const salesAgg = await SalesBill.aggregate(pipeline);
    const soldMedicineIds = salesAgg.map(s => s._id?.toString()).filter(Boolean);

    // Load full medicine docs (with company) so the UI can show brand names
    const soldMeds = soldMedicineIds.length
      ? await Medicine.find({ _id: { $in: soldMedicineIds }, isActive: true }).populate('company', 'name')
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
    const allMedicines = await Medicine.find({ isActive: true }).populate('company', 'name');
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
