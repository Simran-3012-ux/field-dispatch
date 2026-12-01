import mongoose from 'mongoose';

export const EVENT_TYPES = [
  'created', 'status_changed', 'assigned', 'unassigned',
  'note', 'completed', 'part_added', 'archived', 'restored', 'rescheduled',
];

const eventSchema = new mongoose.Schema({
  job: { type: mongoose.Schema.Types.ObjectId, ref: 'Job', required: true, index: true },
  type: { type: String, enum: EVENT_TYPES, required: true },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  data: { type: mongoose.Schema.Types.Mixed, default: {} },
  createdAt: { type: Date, default: Date.now },
}, { versionKey: false });

// Immutability: block every update and delete path.
const blocked = [
  'updateOne', 'updateMany', 'findOneAndUpdate', 'findOneAndReplace',
  'replaceOne', 'findOneAndDelete', 'deleteMany', 'deleteOne',
];
for (const op of blocked) {
  eventSchema.pre(op, function () { throw new Error('Events are immutable'); });
}
eventSchema.pre('save', function () {
  if (!this.isNew) throw new Error('Events are immutable');
});

export default mongoose.model('Event', eventSchema);