import Job from '../models/Job.js';
import Assignment from '../models/Assignment.js';
import { HttpError } from '../utils/httpError.js';

// The query for "running late". Dismissed alerts are left out unless includeDismissed is true.
// Technicians only ever see their own jobs.
export async function lateFilter(user, { includeDismissed = false } = {}) {
  const filter = { archived: false, status: { $ne: 'Completed' }, endAt: { $lt: new Date() } };
  if (!includeDismissed) {
    // Still active if it was never dismissed, or was dismissed for a different window.
    filter.$expr = { $ne: ['$lateDismissedForEndAt', '$endAt'] };
  }
  if (user.role === 'technician') {
    filter._id = { $in: await Assignment.find({ technician: user._id, active: true }).distinct('job') };
  }
  return filter;
}

export async function listAlerts(user) {
  const filter = await lateFilter(user);
  const [jobs, count] = await Promise.all([
    Job.find(filter).sort({ endAt: 1, _id: 1 }).limit(200).lean(),
    Job.countDocuments(filter),
  ]);

  const assignments = await Assignment.find({ job: { $in: jobs.map(j => j._id) }, active: true })
    .populate('technician', 'name');
  const byJob = new Map();
  for (const a of assignments) {
    const key = String(a.job);
    if (!byJob.has(key)) byJob.set(key, []);
    byJob.get(key).push({ _id: a.technician._id, name: a.technician.name });
  }

  const now = Date.now();
  const alerts = jobs.map(j => ({
    ...j,
    technicians: byJob.get(String(j._id)) || [],
    minutesLate: Math.floor((now - j.endAt.getTime()) / 60000),
  }));
  return { alerts, count };
}

export async function countAlerts(user) {
  return Job.countDocuments(await lateFilter(user));
}

export async function dismissAlert(jobId, actor) {
  const job = await Job.findById(jobId);
  if (!job) throw new HttpError(404, 'Job not found');
  if (job.archived || job.status === 'Completed' || job.endAt >= new Date()) {
    throw new HttpError(409, 'This job is not running late, so there is no alert to dismiss');
  }
  if (job.lateDismissedForEndAt && job.lateDismissedForEndAt.getTime() === job.endAt.getTime()) {
    throw new HttpError(409, 'This alert is already dismissed');
  }
  job.lateDismissedForEndAt = job.endAt; // remember WHICH window was dismissed
  await job.save();
  return job;
}