import mongoose from 'mongoose';
import Job from '../models/Job.js';
import Assignment from '../models/Assignment.js';
import { HttpError } from '../utils/httpError.js';

export async function getJobForUser(user, id) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, 'Job not found');
  const job = await Job.findById(id);
  if (!job) throw new HttpError(404, 'Job not found');

  if (user.role === 'technician') {
    const mine = await Assignment.exists({ job: job._id, technician: user._id, active: true });
    if (!mine) throw new HttpError(404, 'Job not found'); // 404, not 403, so we don't reveal the job exists
  }
  return job;
}