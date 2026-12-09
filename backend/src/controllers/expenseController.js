import { createAudited, recordAudit } from '../services/auditService.js';
import { withTransaction } from '../utils/withTransaction.js';
import Expense from '../models/Expense.js';

export const getExpenses = async (req, res, next) => {
  try {
    const { category, startDate, endDate } = req.query;
    const query = {};
    if (category) query.category = category;
    if (startDate || endDate) {
      query.date = {};
      if (startDate) query.date.$gte = new Date(startDate);
      if (endDate) query.date.$lte = new Date(endDate);
    }

    const expenses = await Expense.find(query)
      .populate('recordedBy', 'name')
      .sort({ date: -1 });

    const totalExpense = expenses.reduce((sum, e) => sum + e.amount, 0);

    res.json({
      success: true,
      data: {
        totalExpense,
        expenses
      }
    });
  } catch (error) {
    next(error);
  }
};

export const createExpense = async (req, res, next) => {
  try {
    const { title, category, amount, paymentMode, paidTo, date, notes } = req.body;

    if (!title || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
      return res.status(400).json({ success: false, message: 'Please provide expense title and amount' });
    }

    const expense = await createAudited(Expense, {
      title: title.trim(),
      category: category || 'tea_refreshment',
      amount: Number(amount),
      paymentMode: paymentMode || 'cash',
      paidTo: paidTo?.trim() || '',
      date: date ? new Date(date) : new Date(),
      notes: notes?.trim() || '',
      recordedBy: req.user?._id
    }, req.user._id, 'expense');

    res.status(201).json({ success: true, message: 'Expense recorded successfully', data: expense });
  } catch (error) {
    next(error);
  }
};

export const deleteExpense = async (req, res, next) => {
  try {
    const expense = await withTransaction(async session => {
      const record = await Expense.findByIdAndDelete(req.params.id, { session });
      if (record) {
        await recordAudit({ actor: req.user._id, action: 'deleted', entity: 'expense',
          entityId: record._id, before: record.toObject() }, session);
      }
      return record;
    });
    if (!expense) return res.status(404).json({ success: false, message: 'Expense not found' });
    res.json({ success: true, message: 'Expense deleted successfully' });
  } catch (error) {
    next(error);
  }
};
