import mongoose from 'mongoose';

const assignmentSchema = new mongoose.Schema({
  job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
  technician: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  active: { type: Boolean, default: true },
  assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  removedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  removedAt: Date,
}, { timestamps: true });

// The same technician cannot be actively assigned to the same job twice.
assignmentSchema.index(
  { job: 1, technician: 1 },
  { unique: true, partialFilterExpression: { active: true } }
);

export default mongoose.model('Assignment', assignmentSchema);