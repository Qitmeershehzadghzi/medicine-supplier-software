import mongoose from 'mongoose';
import { DELIVERY_STATUSES } from '../config/constants.js';

const deliveryItemSchema = new mongoose.Schema({
  salesBill: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'SalesBill',
    required: true
  },
  invoiceNumber: {
    type: String,
    required: true
  },
  customer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Customer',
    required: true
  },
  storeName: {
    type: String,
    required: true
  },
  address: {
    type: String,
    required: true
  },
  phone: {
    type: String
  },
  billAmount: {
    type: Number,
    required: true
  },
  cashToCollect: {
    type: Number,
    required: true
  },
  cashCollected: {
    type: Number,
    default: 0
  },
  status: {
    type: String,
    enum: Object.values(DELIVERY_STATUSES),
    default: DELIVERY_STATUSES.PENDING
  },
  deliveryTime: {
    type: Date
  },
  remarks: {
    type: String
  }
});

const deliverySheetSchema = new mongoose.Schema({
  sheetNumber: {
    type: String,
    required: true,
    unique: true
  },
  date: {
    type: Date,
    default: Date.now
  },
  deliveryBoy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  routeArea: {
    type: String,
    required: true
  },
  invoices: [deliveryItemSchema],
  totalInvoicesCount: {
    type: Number,
    default: 0
  },
  totalAmountToCollect: {
    type: Number,
    default: 0
  },
  totalAmountCollected: {
    type: Number,
    default: 0
  },
  status: {
    type: String,
    enum: ['active', 'completed', 'partial'],
    default: 'active'
  },
  handedOverToAdmin: {
    type: Boolean,
    default: false
  },
  notes: {
    type: String
  }
}, {
  timestamps: true,
  optimisticConcurrency: true
});

export default mongoose.model('DeliverySheet', deliverySheetSchema);
