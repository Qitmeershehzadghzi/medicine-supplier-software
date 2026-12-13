import { performanceIndexes } from '../utils/performanceIndexes.js';
import mongoose from 'mongoose';

const batchStockSchema = new mongoose.Schema({
  medicine: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Medicine',
    required: true,
    index: true
  },
  batchNumber: {
    type: String,
    required: [true, 'Batch number is required'],
    trim: true,
    uppercase: true,
    index: true
  },
  expiryDate: {
    type: Date,
    required: [true, 'Expiry date is required'],
    index: true
  },
  // All stock is tracked in WHOLE BOXES (this supplier does not sell strips/tablets)
  costPriceBox: {
    type: Number,
    required: true,
    default: 0
  },
  tpPriceBox: {
    type: Number,
    required: true,
    default: 0
  },
  mrpPriceBox: {
    type: Number,
    required: true,
    default: 0
  },
  totalBoxesAvailable: {
    type: Number,
    required: true,
    default: 0,
    min: 0
  },
  totalBoxesInward: {
    type: Number,
    default: 0
  },
  supplierCompany: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company'
  },
  purchaseBillId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'PurchaseBill'
  },
  warehouseRack: {
    type: String,
    default: 'A-1'
  },
  isDamaged: {
    type: Boolean,
    default: false
  }
}, {
  timestamps: true
});

// Compound index to ensure uniqueness per medicine and batch
batchStockSchema.index({ medicine: 1, batchNumber: 1 }, { unique: true });

performanceIndexes(batchStockSchema, 'BatchStock');
export default mongoose.model('BatchStock', batchStockSchema);
