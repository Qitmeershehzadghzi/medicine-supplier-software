import { performanceIndexes } from '../utils/performanceIndexes.js';
import mongoose from 'mongoose';

const expenseSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true,
    trim: true
  },
  category: {
    type: String,
    enum: ['petrol_fuel', 'tea_refreshment', 'office_rent', 'staff_salary', 'electricity_utility', 'godown_warehouse', 'packaging_cartons', 'vehicle_maintenance', 'miscellaneous'],
    default: 'tea_refreshment'
  },
  amount: {
    type: Number,
    required: true,
    min: 0
  },
  paymentMode: {
    type: String,
    enum: ['cash', 'online', 'bank_transfer', 'cheque'],
    default: 'cash'
  },
  paidTo: {
    type: String,
    trim: true
  },
  date: {
    type: Date,
    default: Date.now,
    index: true
  },
  notes: {
    type: String,
    trim: true
  },
  recordedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

performanceIndexes(expenseSchema, 'Expense');
export default mongoose.model('Expense', expenseSchema);
