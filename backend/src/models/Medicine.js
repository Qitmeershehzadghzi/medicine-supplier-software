import mongoose from 'mongoose';
import { MEDICINE_CATEGORIES } from '../config/constants.js';

const medicineSchema = new mongoose.Schema({
  brandName: {
    type: String,
    required: [true, 'Brand name is required'],
    trim: true,
    index: true
  },
  genericFormula: {
    type: String,
    required: [true, 'Generic/Formula is required'],
    trim: true,
    index: true
  },
  strength: { type: String, trim: true, maxlength: 80 },
  category: {
    type: String,
    enum: MEDICINE_CATEGORIES,
    default: 'Tablets'
  },
  company: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Company',
    required: [true, 'Company / Manufacturer is required']
  },
  packaging: {
    // This supplier trades in WHOLE BOXES only. A carton is just a shipping
    // container of boxes used when receiving inward stock from the company.
    boxesPerCarton: { type: Number, default: 10, min: 1 },
    unitLabel: { type: String, default: 'Box' } // Informational: what one box contains
  },
  pricing: {
    // All prices are PER BOX (wholesale box rate).
    costPerBox: { type: Number, required: true, default: 0 },
    tpPerBox: { type: Number, required: true, default: 0 }, // Trade Price per box
    mrpPerBox: { type: Number, required: true, default: 0 }, // MRP printed per box
    defaultTradeDiscount: { type: Number, default: 0 } // Percentage
  },
  reorderLevelBoxes: {
    type: Number,
    default: 20 // Warning triggered when total sellable boxes < this
  },
  storageLocation: {
    type: String,
    default: 'Rack A-1'
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

export default mongoose.model('Medicine', medicineSchema);
