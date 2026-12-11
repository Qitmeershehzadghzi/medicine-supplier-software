import Expense from '../models/Expense.js';
import LedgerEntry from '../models/LedgerEntry.js';
import { TRANSACTION_TYPES } from '../config/constants.js';

const { SALE, PURCHASE, PAYMENT_IN, PAYMENT_OUT, INVOICE_REVISION } = TRANSACTION_TYPES;

export async function getMonthlyActivity(req, res, next) {
  try {
    const { month } = req.query;
    if (typeof month !== 'string' || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(month)) {
      return res.status(400).json({ success: false, message: 'Choose a valid month (YYYY-MM).' });
    }

    const [year, monthNumber] = month.split('-').map(Number);
    // Accounts use Pakistan calendar days, regardless of the server time zone.
    const date = {
      $gte: new Date(Date.UTC(year, monthNumber - 1, 1, -5)),
      $lt: new Date(Date.UTC(year, monthNumber, 1, -5))
    };
    const [ledger, expenses] = await Promise.all([
      LedgerEntry.find({ date }).maxTimeMS(5000)
        .select('date referenceNo transactionType debit credit partyType customer company paymentMethod description invoicePaidChange')
        .populate('customer', 'storeName').populate('company', 'name').lean(),
      Expense.find({ date }).maxTimeMS(5000).select('date title amount paymentMode paidTo').lean()
    ]);
    const entries = ledger.map(entry => ({
      id: entry._id,
      date: entry.date,
      reference: entry.referenceNo,
      kind: entry.transactionType,
      party: entry.customer?.storeName || entry.company?.name || '',
      description: entry.description,
      method: entry.paymentMethod,
      debit: entry.debit,
      credit: entry.credit,
      moneyIn: entry.transactionType === INVOICE_REVISION ? Math.max(0, entry.invoicePaidChange || 0)
        : [SALE, PAYMENT_IN].includes(entry.transactionType) ? entry.credit || 0 : 0,
      moneyOut: entry.transactionType === INVOICE_REVISION ? Math.max(0, -(entry.invoicePaidChange || 0))
        : [PURCHASE, PAYMENT_OUT].includes(entry.transactionType) ? entry.debit || 0 : 0
    }));
    for (const expense of expenses) {
      entries.push({
        id: expense._id, date: expense.date, kind: 'expense', party: expense.paidTo,
        description: expense.title, method: expense.paymentMode, moneyIn: 0, moneyOut: expense.amount
      });
    }
    entries.sort((a, b) => b.date - a.date || String(b.id).localeCompare(String(a.id)));
    const totals = entries.reduce((sum, entry) => {
      sum.in += Math.round(entry.moneyIn * 100);
      sum.out += Math.round(entry.moneyOut * 100);
      return sum;
    }, { in: 0, out: 0 });

    res.json({ success: true, data: {
      entries, totals: { moneyIn: totals.in / 100, moneyOut: totals.out / 100, net: (totals.in - totals.out) / 100 }
    } });
  } catch (error) {
    next(error);
  }
}
