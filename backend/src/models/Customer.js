import mongoose from 'mongoose';

const customerSchema = new mongoose.Schema({
  storeName: {
    type: String,
    required: [true, 'Medical Store name is required'],
    trim: true,
    index: true
  },
  ownerName: {
    type: String,
    trim: true
  },
  phone: {
    type: String,
    required: [true, 'Phone number is required'],
    trim: true
  },
  whatsapp: {
    type: String,
    trim: true
  },
  address: {
    type: String,
    required: [true, 'Address is required'],
    trim: true
  },
  routeArea: {
    type: String,
    required: [true, 'Route/Area is required'],
    trim: true,
    index: true
  },
  drugLicenseNo: {
    type: String,
    trim: true
  },
  ntnCnic: {
    type: String,
    trim: true,
    index: true
  },
  creditLimit: {
    type: Number,
    default: 50000 // Max allowed credit in PKR
  },
  creditDays: {
    type: Number,
    default: 15 // Standard credit duration in days
  },
  paymentTerms: {
    type: String,
    enum: ['cash', 'credit', 'cheque', 'partial'],
    default: 'credit'
  },
  currentBalance: {
    type: Number,
    default: 0 // Positive means customer owes us (receivable)
  },
  salesMutationVersion: { type: Number, select: false },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

export default mongoose.model('Customer', customerSchema);
