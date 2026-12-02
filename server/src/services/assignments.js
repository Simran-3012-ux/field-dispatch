import mongoose from 'mongoose';
import Job from '../models/Job.js';
import User from '../models/User.js';
import Assignment from '../models/Assignment.js';
import { logEvent } from './events.js';
import { withLock } from '../utils/mutex.js';
import { HttpError } from '../utils/httpError.js';

// Finds another (non-archived) job of this technician whose window overlaps the given job.
export async function findConflict(technicianId, job) {
  const jobIds = await Assignment.find({ technician: technicianId, active: true }).distinct('job');
  return Job.findOne({
    _id: { $in: jobIds, $ne: job._id },
    archived: false,
    startAt: { $lt: job.endAt },
    endAt: { $gt: job.startAt },
  });
}

export const describeConflict = c =>
  `overlaps with "${c.customerName}" on ${c.scheduledDate} at ${c.startTime} (${c.durationMin} min)`;

export function assignTechnician(jobId, technicianId, actor) {
  if (!mongoose.isValidObjectId(technicianId)) throw new HttpError(400, 'A valid technicianId is required');

  // Lock per technician, so check + insert happen as one step.
  return withLock(`tech:${technicianId}`, async () => {
    const job = await Job.findById(jobId);
    if (!job) throw new HttpError(404, 'Job not found');
    if (job.archived) throw new HttpError(409, 'Archived jobs cannot be assigned. Restore the job first.');
    if (job.status === 'Completed') throw new HttpError(409, 'Completed jobs cannot be assigned');

    const tech = await User.findOne({ _id: technicianId, role: 'technician' });
    if (!tech) throw new HttpError(404, 'Technician not found');

    if (await Assignment.exists({ job: job._id, technician: tech._id, active: true })) {
      throw new HttpError(409, `${tech.name} is already assigned to this job`);
    }

    const conflict = await findConflict(tech._id, job);
    if (conflict) throw new HttpError(409, `${tech.name} is already booked: this job ${describeConflict(conflict)}`);

    await Assignment.create({ job: job._id, technician: tech._id, assignedBy: actor._id });
    await logEvent(job._id, 'assigned', actor._id, { technician: tech._id, technicianName: tech.name });

    if (job.status === 'Unassigned') {
      job.status = 'Assigned';
      await job.save();
      await logEvent(job._id, 'status_changed', actor._id, { from: 'Unassigned', to: 'Assigned' });
    }
    return job;
  });
}

export async function unassignTechnician(jobId, technicianId, actor) {
  const job = await Job.findById(jobId);
  if (!job) throw new HttpError(404, 'Job not found');
  if (job.status === 'Completed') throw new HttpError(409, 'Cannot change technicians on a completed job');

  const assignment = await Assignment.findOne({ job: job._id, technician: technicianId, active: true });
  if (!assignment) throw new HttpError(404, 'That technician is not assigned to this job');

  const remaining = await Assignment.countDocuments({ job: job._id, active: true });
  if (remaining === 1 && job.status !== 'Assigned') {
    throw new HttpError(409, `Cannot remove the only technician while the job is ${job.status}`);
  }

  assignment.active = false;
  assignment.removedBy = actor._id;
  assignment.removedAt = new Date();
  await assignment.save();
  const tech = await User.findById(technicianId).select('name');
  await logEvent(job._id, 'unassigned', actor._id, { technician: technicianId, technicianName: tech?.name });

  // No technicians left on an Assigned job: it goes back to Unassigned.
  if (remaining === 1) {
    job.status = 'Unassigned';
    await job.save();
    await logEvent(job._id, 'status_changed', actor._id, { from: 'Assigned', to: 'Unassigned' });
  }
  return job;
}