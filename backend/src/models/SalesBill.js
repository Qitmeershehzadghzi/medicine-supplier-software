import { performanceIndexes } from '../utils/performanceIndexes.js';
import mongoose from 'mongoose';
import { PAYMENT_MODES, DELIVERY_STATUSES } from '../config/constants.js';

const salesItemSchema = new mongoose.Schema({
  medicine: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Medicine',
    required: true
  },
  batchStock: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'BatchStock'
  },
  medicineName: String,
  medicineStrength: String,
  batchNumber: {
    type: String,
    required: true
  },
  expiryDate: {
    type: Date,
    required: true
  },
  quantityBoxes: {
    type: Number,
    required: true,
    min: 0, // An allocation can contain only bonus boxes.
    validate: {
      validator(value) { return value > 0 || this.bonusBoxes > 0; },
      message: 'An invoice batch must contain at least one box'
    }
  },
  bonusBoxes: {
    type: Number,
    default: 0 // Free scheme boxes given to store (e.g. 10+1)
  },
  unitCostBox: {
    type: Number,
    default: 0 // For calculating exact margin/profit
  },
  tpPriceBox: {
    type: Number,
    required: true
  },
  mrpPriceBox: {
    type: Number,
    required: true
  },
  discountPercent: {
    type: Number,
    default: 0
  },
  lineTotal: {
    type: Number,
    required: true
  }
});

const salesBillSchema = new mongoose.Schema({
  invoiceNumber: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  customer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: true,
    index: true
  },
  biller: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  invoiceDate: {
    type: Date,
    default: Date.now
  },
  items: [salesItemSchema],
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
  paymentMode: {
    type: String,
    enum: Object.values(PAYMENT_MODES),
    default: PAYMENT_MODES.CREDIT
  },
  paidAmount: {
    type: Number,
    default: 0
  },
  creditAmount: {
    type: Number,
    default: 0
  },
  deliveryStatus: {
    type: String,
    enum: Object.values(DELIVERY_STATUSES),
    default: DELIVERY_STATUSES.PENDING
  },
  deliveryBoy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  totalProfit: {
    type: Number,
    default: 0
  },
  revision: { type: Number, default: 0 },
  cancelledAt: Date,
  cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  cancellationReason: String,
  notes: {
    type: String,
    trim: true
  }
}, {
  timestamps: true
});

salesBillSchema.index({ invoiceDate: -1, _id: -1 });
salesBillSchema.index({ customer: 1, invoiceDate: -1, _id: -1 });
salesBillSchema.index({ biller: 1, invoiceDate: -1, _id: -1 });

performanceIndexes(salesBillSchema, 'SalesBill');
export default mongoose.model('SalesBill', salesBillSchema);
