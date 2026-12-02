import mongoose from 'mongoose';
import { computeWindow } from '../utils/time.js';

export const STATUSES = ['Unassigned', 'Assigned', 'En Route', 'On Site', 'Completed'];
export const PRIORITIES = ['Low', 'Medium', 'High', 'Emergency'];

const jobSchema = new mongoose.Schema({
  customerName: { type: String, required: true, trim: true },
  siteAddress: { type: String, required: true, trim: true },
  description: { type: String, required: true },
  priority: { type: String, enum: PRIORITIES, default: 'Medium' },
  status: { type: String, enum: STATUSES, default: 'Unassigned', index: true },

  scheduledDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  startTime: { type: String, required: true, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
  durationMin: { type: Number, required: true, min: 15, max: 1440 },

  startAt: { type: Date, index: true },
  endAt: { type: Date, index: true },

  archived: { type: Boolean, default: false, index: true },
  completionNote: String,
  completedAt: Date,
  lateDismissedForEndAt: Date,

  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

// Keeps startAt/endAt in sync whenever a job is saved.
jobSchema.pre('validate', function () {
  if (!this.scheduledDate || !this.startTime || !this.durationMin) return; // "required" checks report these
  const { startAt, endAt } = computeWindow(this.scheduledDate, this.startTime, this.durationMin);
  this.startAt = startAt;
  this.endAt = endAt;
});

export default mongoose.model('Job', jobSchema);