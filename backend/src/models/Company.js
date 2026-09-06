import mongoose from 'mongoose';

const companySchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Company name is required'],
    trim: true,
    unique: true
  },
  code: {
    type: String,
    trim: true,
    uppercase: true
  },
  contactPerson: {
    type: String,
    trim: true
  },
  phone: {
    type: String,
    trim: true
  },
  email: {
    type: String,
    trim: true,
    lowercase: true
  },
  address: {
    type: String,
    trim: true
  },
  ntnCnic: {
    type: String,
    trim: true,
    index: true
  },
  paymentTerms: {
    type: String,
    enum: ['cash', 'credit', 'cheque', 'advance'],
    default: 'credit'
  },
  paymentTermsDays: {
    type: Number,
    default: 30
  },
  currentBalance: {
    type: Number,
    default: 0 // Negative means we owe the company (payable)
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

export default mongoose.model('Company', companySchema);
