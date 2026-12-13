import { performanceIndexes } from '../utils/performanceIndexes.js';
import mongoose from 'mongoose';
import { RETURN_TYPES } from '../config/constants.js';

const returnItemSchema = new mongoose.Schema({
  medicine: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Medicine',
    required: true
  },
  batchNumber: {
    type: String,
    required: true
  },
  expiryDate: {
    type: Date
  },
  quantityBoxes: {
    type: Number,
    required: true,
    min: 1
  },
  ratePerBox: {
    type: Number,
    required: true
  },
  lineTotal: {
    type: Number,
    required: true
  },
  unitCostBox: { type: Number, default: 0 },
  reason: {
    type: String,
    enum: ['near_expiry', 'expired', 'damaged', 'slow_moving', 'excess_stock', 'wrong_supply'],
    default: 'near_expiry'
  }
});

const returnClaimSchema = new mongoose.Schema({
  claimNumber: {
    type: String,
    required: true,
    unique: true
  },
  returnType: {
    type: String,
    enum: Object.values(RETURN_TYPES),
    required: true
  },
  // If sales_return -> customer, if purchase_return -> company
  customer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer'
  },
  company: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company'
  },
  claimDate: {
    type: Date,
    default: Date.now
  },
  items: [returnItemSchema],
  totalAmount: {
    type: Number,
    required: true
  },
  profitImpact: { type: Number, default: 0 },
  creditDebitNoteNo: {
    type: String
  },
  status: {
    type: String,
    enum: ['draft', 'approved', 'claimed', 'settled', 'rejected'],
    default: 'approved'
  },
  remarks: {
    type: String
  },
  processedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

returnClaimSchema.index({ customer:1, claimDate:1, _id:1 });
returnClaimSchema.index({ company:1, claimDate:1, _id:1 });
performanceIndexes(returnClaimSchema, 'ReturnClaim');
export default mongoose.model('ReturnClaim', returnClaimSchema);
