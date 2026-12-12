import SalesBill from '../models/SalesBill.js';
import Customer from '../models/Customer.js';
import LedgerEntry from '../models/LedgerEntry.js';
import Expense from '../models/Expense.js';
import { TRANSACTION_TYPES } from '../config/constants.js';

const pakistanTime = 'Asia/Karachi';
const dayMs = 86400000;
const dayLabel = new Intl.DateTimeFormat('en-CA', { timeZone: pakistanTime, year: 'numeric', month: '2-digit', day: '2-digit' });
const round = value => Math.round(value * 100) / 100;
const { SALE, PURCHASE, PAYMENT_IN, PAYMENT_OUT, INVOICE_REVISION } = TRANSACTION_TYPES;

export async function getDashboardCharts(_req, res, next) {
  try {
    const now = new Date();
    const today = dayLabel.format(now);
    const startToday = new Date(today + 'T00:00:00+05:00');
    const startWeek = new Date(startToday - 6 * dayMs);
    const startMonth = new Date(today.slice(0, 7) + '-01T00:00:00+05:00');
    const week = { $gte: startWeek, $lte: now };
    const month = { $gte: startMonth, $lte: now };
    const [sales, companies, [receivable], [cash], [expenses]] = await Promise.all([
      SalesBill.aggregate([
        { $match: { cancelledAt: null, invoiceDate: week } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$invoiceDate', timezone: pakistanTime } },
          amount: { $sum: '$netAmount' }, invoices: { $sum: 1 } } }
      ]),
      SalesBill.aggregate([
        { $match: { cancelledAt: null, invoiceDate: month } },
        { $unwind: '$items' },
        { $group: { _id: '$items.medicine', amount: { $sum: '$items.lineTotal' } } },
        { $lookup: { from: 'medicines', localField: '_id', foreignField: '_id', as: 'medicine' } },
        { $group: { _id: { $ifNull: [{ $arrayElemAt: ['$medicine.company', 0] }, null] }, amount: { $sum: '$amount' } } },
        { $match: { amount: { $gt: 0 } } },
        { $sort: { amount: -1, _id: 1 } },
        { $limit: 5 },
        { $lookup: { from: 'companies', localField: '_id', foreignField: '_id', as: 'company' } },
        { $project: { amount: 1, name: { $ifNull: [{ $arrayElemAt: ['$company.name', 0] }, 'Unassigned company'] } } }
      ]),
      Customer.aggregate([
        { $match: { currentBalance: { $gt: 0 } } },
        { $group: { _id: null, amount: { $sum: '$currentBalance' } } }
      ]),
      LedgerEntry.aggregate([
        { $match: { date: month, paymentMethod: 'cash',
          transactionType: { $in: [SALE, PURCHASE, PAYMENT_IN, PAYMENT_OUT, INVOICE_REVISION] } } },
        { $group: { _id: null,
          received: { $sum: { $cond: [{ $in: ['$transactionType', [SALE, PAYMENT_IN]] }, '$credit',
            { $max: [0, { $ifNull: ['$invoicePaidChange', 0] }] }] } },
          paid: { $sum: { $cond: [{ $in: ['$transactionType', [PURCHASE, PAYMENT_OUT]] }, '$debit',
            { $max: [0, { $multiply: [-1, { $ifNull: ['$invoicePaidChange', 0] }] }] }] } }
        } }
      ]),
      Expense.aggregate([
        { $match: { date: month, paymentMode: { $in: ['cash', null] } } },
        { $group: { _id: null, amount: { $sum: '$amount' } } }
      ])
    ]);
    const byDate = new Map(sales.map(row => [row._id, row]));
    const dailySales = Array.from({ length: 7 }, (_, index) => {
      const date = dayLabel.format(new Date(startWeek.getTime() + index * dayMs));
      return { date, amount: round(byDate.get(date)?.amount ?? 0), invoices: byDate.get(date)?.invoices ?? 0 };
    });
    const received = round(cash?.received ?? 0);
    const paid = round((cash?.paid ?? 0) + (expenses?.amount ?? 0));
    res.json({ success: true, data: {
      month: today.slice(0, 7), dailySales, topCompanies: companies.map(row => ({ ...row, amount: round(row.amount) })),
      cash: { received, paid, net: round(received - paid) }, receivables: round(receivable?.amount ?? 0)
    } });
  } catch (error) { next(error); }
}
