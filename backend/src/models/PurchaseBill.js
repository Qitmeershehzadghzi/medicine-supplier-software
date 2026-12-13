import { performanceIndexes } from '../utils/performanceIndexes.js';
import mongoose from 'mongoose';

const purchaseItemSchema = new mongoose.Schema({
  medicine: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Medicine',
    required: true
  },
  batchNumber: {
    type: String,
    required: true,
    uppercase: true,
    trim: true
  },
  expiryDate: {
    type: Date,
    required: true
  },
  packagingBought: {
    cartons: { type: Number, default: 0 }, // 1 carton = boxesPerCarton boxes
    boxes: { type: Number, default: 0 }
  },
  totalBoxes: {
    type: Number,
    required: true
  },
  bonusBoxes: {
    type: Number,
    default: 0 // Free scheme boxes (e.g. 100+10)
  },
  costPriceBox: {
    type: Number,
    required: true
  },
  tpPriceBox: {
    type: Number,
    required: true
  },
  mrpPriceBox: {
    type: Number,
    required: true
  },
  tradeDiscountPercent: {
    type: Number,
    default: 0
  },
  cashDiscountPercent: {
    type: Number,
    default: 0
  },
  lineTotal: {
    type: Number,
    required: true
  }
});

const purchaseBillSchema = new mongoose.Schema({
  billNumber: {
    type: String,
    required: true,
    unique: true,
    trim: true
  },
  company: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: true
  },
  billDate: {
    type: Date,
    default: Date.now
  },
  receivedDate: {
    type: Date,
    default: Date.now
  },
  items: [purchaseItemSchema],
  grossAmount: {
    type: Number,
    required: true
  },
  totalDiscountAmount: {
    type: Number,
    default: 0
  },
  netAmount: {
    type: Number,
    required: true
  },
  paidAmount: {
    type: Number,
    default: 0
  },
  paymentMode: {
    type: String,
    enum: ['cash', 'credit', 'bank_transfer', 'online', 'cheque'],
    default: 'credit'
  },
  notes: {
    type: String,
    trim: true
  },
  receivedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

purchaseBillSchema.index({ company:1, billDate:-1, _id:-1 });
purchaseBillSchema.index({billDate:-1,_id:-1});
performanceIndexes(purchaseBillSchema, 'PurchaseBill');
export default mongoose.model('PurchaseBill', purchaseBillSchema);
