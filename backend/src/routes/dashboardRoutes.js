import { authorize } from '../middleware/workspaceRoles.js';
import express from 'express';
import SalesBill from '../models/SalesBill.js';
import PurchaseBill from '../models/PurchaseBill.js';
import Customer from '../models/Customer.js';
import Medicine from '../models/Medicine.js';
import BatchStock from '../models/BatchStock.js';
import Expense from '../models/Expense.js';
import { protect } from '../middleware/authMiddleware.js';
import { getDashboardCharts } from '../controllers/dashboardChartsController.js';

const router = express.Router();

router.use(protect, authorize());
router.get('/charts', getDashboardCharts);

// GET /api/dashboard - KPI summary (financial data -> not for delivery role)
router.get('/', async (req, res, next) => {
  try {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    // Sales KPIs
    const monthlySales = await SalesBill.aggregate([
      { $match: { cancelledAt: null, invoiceDate: { $gte: startOfMonth } } },
      { $group: { _id: null, totalSales: { $sum: '$netAmount' }, totalProfit: { $sum: '$totalProfit' }, count: { $sum: 1 } } }
    ]);

    const todaySales = await SalesBill.aggregate([
      { $match: { cancelledAt: null, invoiceDate: { $gte: startOfToday } } },
      { $group: { _id: null, totalSales: { $sum: '$netAmount' }, count: { $sum: 1 } } }
    ]);

    // Purchase KPIs
    const monthlyPurchases = await PurchaseBill.aggregate([
      { $match: { billDate: { $gte: startOfMonth } } },
      { $group: { _id: null, totalPurchases: { $sum: '$netAmount' }, count: { $sum: 1 } } }
    ]);

    // Stock value (whole boxes)
    const stockValue = await BatchStock.aggregate([
      { $match: { totalBoxesAvailable: { $gt: 0 } } },
      { $group: { _id: null, totalValue: { $sum: { $multiply: ['$totalBoxesAvailable', '$costPriceBox'] } }, totalBoxes: { $sum: '$totalBoxesAvailable' } } }
    ]);

    // Customer receivables
    const customerReceivables = await Customer.aggregate([
      { $match: { currentBalance: { $gt: 0 } } },
      { $group: { _id: null, totalReceivable: { $sum: '$currentBalance' }, count: { $sum: 1 } } }
    ]);

    // Expenses
    const monthlyExpenses = await Expense.aggregate([
      { $match: { date: { $gte: startOfMonth } } },
      { $group: { _id: null, totalExpenses: { $sum: '$amount' } } }
    ]);

    // Recent invoices
    const recentInvoices = await SalesBill.find({ cancelledAt: null })
      .populate('customer', 'storeName phone routeArea')
      .sort({ invoiceDate: -1 })
      .limit(10);

    // Daily sales trend (last 7 days)
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const dailyTrend = await SalesBill.aggregate([
      { $match: { cancelledAt: null, invoiceDate: { $gte: sevenDaysAgo } } },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$invoiceDate' } },
          sales: { $sum: '$netAmount' },
          profit: { $sum: '$totalProfit' },
          count: { $sum: 1 }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    // Top selling medicines
    const topMedicines = await SalesBill.aggregate([
      { $match: { cancelledAt: null, invoiceDate: { $gte: startOfMonth } } },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.medicine',
          totalBoxes: { $sum: '$items.quantityBoxes' },
          totalRevenue: { $sum: '$items.lineTotal' }
        }
      },
      { $sort: { totalRevenue: -1 } },
      { $limit: 5 },
      {
        $lookup: {
          from: 'medicines',
          localField: '_id',
          foreignField: '_id',
          as: 'medicine'
        }
      },
      { $unwind: { path: '$medicine', preserveNullAndEmptyArrays: true } }
    ]);

    const result = {
      summary: {
        monthlySales: monthlySales[0]?.totalSales || 0,
        monthlyProfit: monthlySales[0]?.totalProfit || 0,
        monthlySalesCount: monthlySales[0]?.count || 0,
        todaySales: todaySales[0]?.totalSales || 0,
        todaySalesCount: todaySales[0]?.count || 0,
        monthlyPurchases: monthlyPurchases[0]?.totalPurchases || 0,
        stockValue: stockValue[0]?.totalValue || 0,
        totalStockBoxes: stockValue[0]?.totalBoxes || 0,
        totalReceivable: customerReceivables[0]?.totalReceivable || 0,
        receivableCustomers: customerReceivables[0]?.count || 0,
        monthlyExpenses: monthlyExpenses[0]?.totalExpenses || 0
      },
      dailyTrend,
      topMedicines,
      recentInvoices
    };

    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

export default router;
