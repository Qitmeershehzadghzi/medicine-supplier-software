import { performanceIndexes } from '../utils/performanceIndexes.js';
import mongoose from 'mongoose';
import { TRANSACTION_TYPES } from '../config/constants.js';

const ledgerEntrySchema = new mongoose.Schema({
  partyType: {
    type: String,
    enum: ['customer', 'company'],
    required: true,
    index: true
  },
  customer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    index: true
  },
  company: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    index: true
  },
  date: {
    type: Date,
    default: Date.now,
    index: true
  },
  transactionType: {
    type: String,
    enum: Object.values(TRANSACTION_TYPES),
    required: true
  },
  referenceNo: {
    type: String, // Invoice No, Bill No, Return Claim No, Payment Receipt No
    required: true
  },
  debit: {
    type: Number,
    default: 0
  },
  credit: {
    type: Number,
    default: 0
  },
  invoiceNetChange: Number,
  invoicePaidChange: Number,
  balanceAfter: {
    type: Number,
    required: true
  },
  paymentMethod: {
    // Includes all PAYMENT_MODES (cash/credit/cheque/online) + internal bookkeeping modes
    type: String,
    enum: ['cash', 'credit', 'cheque', 'bank_transfer', 'online', 'credit_note', 'debit_note', 'adjustment', 'none'],
    default: 'none'
  },
  chequeNumber: {
    type: String
  },
  chequeDate: {
    type: Date
  },
  description: {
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

ledgerEntrySchema.index({ customer: 1, referenceNo: 1, transactionType: 1 });

ledgerEntrySchema.index({ customer:1, date:1, createdAt:1, _id:1 });
ledgerEntrySchema.index({ company:1, date:1, createdAt:1, _id:1 });
performanceIndexes(ledgerEntrySchema, 'LedgerEntry');
export default mongoose.model('LedgerEntry', ledgerEntrySchema);
