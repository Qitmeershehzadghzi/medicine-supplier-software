import mongoose from 'mongoose';

export default mongoose.model('BusinessProfile', new mongoose.Schema({
  _id: String,
  name: { type: String, required: true, maxlength: 120 },
  address: { type: String, required: true, maxlength: 300 },
  phone: { type: String, required: true, maxlength: 50 },
  license: { type: String, required: true, maxlength: 100 },
  logo: String
}, { timestamps: true }));
