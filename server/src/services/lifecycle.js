import PartUsed from '../models/PartUsed.js';
import { logEvent } from './events.js';
import { HttpError } from '../utils/httpError.js';

// The ONLY legal moves done through the status route.
// Unassigned -> Assigned happens only through assigning a technician.
const NEXT = { 'Assigned': 'En Route', 'En Route': 'On Site', 'On Site': 'Completed' };

export async function changeStatus(job, newStatus, body, actor) {
  if (job.archived) throw new HttpError(409, 'Archived jobs cannot change status. Restore the job first.');
  if (job.status === 'Completed') throw new HttpError(409, 'This job is already completed and cannot change');
  if (job.status === 'Unassigned') {
    throw new HttpError(409, 'An Unassigned job moves forward only when a dispatcher assigns a technician');
  }
  if (newStatus === 'Assigned' || newStatus === 'Unassigned') {
    throw new HttpError(409, `Status cannot be set to ${newStatus} directly. Use assignment instead.`);
  }
  if (NEXT[job.status] !== newStatus) {
    throw new HttpError(409, `Illegal move: ${job.status} -> ${newStatus}. The next step from ${job.status} is ${NEXT[job.status]}.`);
  }

  const from = job.status;
  let parts = [];

  if (newStatus === 'Completed') {
    const note = (body.completionNote || '').trim();
    if (!note) throw new HttpError(400, 'A completion note is required to complete a job');
    parts = await PartUsed.find({ job: job._id });
    if (parts.length === 0) throw new HttpError(400, 'At least one part used must be recorded before completing a job');
    job.completionNote = note;
    job.completedAt = new Date();
  }

  job.status = newStatus;
  await job.save();
  await logEvent(job._id, 'status_changed', actor._id, { from, to: newStatus });
  if (newStatus === 'Completed') {
    await logEvent(job._id, 'completed', actor._id, {
      note: job.completionNote,
      parts: parts.map(p => ({ partName: p.partName, quantity: p.quantity })),
    });
  }
  return job;
}