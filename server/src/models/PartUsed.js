import mongoose from 'mongoose';

const partSchema = new mongoose.Schema({
  job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
  partName: { type: String, required: true, trim: true },
  quantity: { type: Number, required: true, min: 1 },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
}, { timestamps: true });

export default mongoose.model('PartUsed', partSchema);