import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  batchStock: { type: mongoose.Schema.Types.ObjectId, ref: 'BatchStock', required: true },
  medicine: { type: mongoose.Schema.Types.ObjectId, ref: 'Medicine', required: true },
  boxes: { type: Number, min: 1, required: true },
  lossAmount: { type: Number, min: 0, required: true },
  reason: { type: String, required: true },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });
schema.index({createdAt:1});
export default mongoose.model('StockAdjustment', schema);
