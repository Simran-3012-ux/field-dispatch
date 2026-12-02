import mongoose from 'mongoose';
import Job from '../models/Job.js';
import User from '../models/User.js';
import { assignTechnician } from './assignments.js';
import { HttpError } from '../utils/httpError.js';

const MAX_BULK = 50;

// Assigns each job to the technician ONE BY ONE. A refusal for one job never stops the others.
export async function bulkAssign(jobIds, technicianId, date, actor) {
  if (!Array.isArray(jobIds) || jobIds.length === 0) throw new HttpError(400, 'jobIds must be a non-empty list');
  if (jobIds.length > MAX_BULK) throw new HttpError(400, `You can bulk-assign at most ${MAX_BULK} jobs at once`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) throw new HttpError(400, 'date must look like YYYY-MM-DD');
  if (!mongoose.isValidObjectId(technicianId)) throw new HttpError(400, 'A valid technicianId is required');

  const tech = await User.findOne({ _id: technicianId, role: 'technician' });
  if (!tech) throw new HttpError(404, 'Technician not found');

  const ids = [...new Set(jobIds.map(String))];
  const validIds = ids.filter(id => mongoose.isValidObjectId(id));

  // Process in time order, so results are predictable: the earlier job wins an overlap.
  const jobs = await Job.find({ _id: { $in: validIds } }).sort({ startAt: 1, _id: 1 });
  const results = [];

  for (const job of jobs) {
    const row = { jobId: job._id, customerName: job.customerName, startTime: job.startTime };
    if (job.archived) {
      results.push({ ...row, outcome: 'refused', reason: 'Job is archived' });
    } else if (job.scheduledDate !== date) {
      results.push({ ...row, outcome: 'refused', reason: `Job is scheduled for ${job.scheduledDate}, not ${date}` });
    } else if (job.status !== 'Unassigned') {
      results.push({ ...row, outcome: 'refused', reason: `Job is ${job.status}; only Unassigned jobs can be bulk-assigned` });
    } else {
      try {
        await assignTechnician(job._id, tech._id, actor); // same overlap check as single assign
        results.push({ ...row, outcome: 'assigned' });
      } catch (err) {
        if (!(err instanceof HttpError)) throw err;
        results.push({ ...row, outcome: 'refused', reason: err.message });
      }
    }
  }

  // Ids that were malformed or don't exist
  const found = new Set(jobs.map(j => String(j._id)));
  for (const id of ids) {
    if (!found.has(id)) results.push({ jobId: id, outcome: 'refused', reason: 'Job not found' });
  }

  const assigned = results.filter(r => r.outcome === 'assigned').length;
  return {
    date,
    technician: { _id: tech._id, name: tech.name },
    summary: { requested: ids.length, assigned, refused: ids.length - assigned },
    results,
  };
}