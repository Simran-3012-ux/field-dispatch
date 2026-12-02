import mongoose from 'mongoose';
import Job, { STATUSES, PRIORITIES } from '../models/Job.js';
import Assignment from '../models/Assignment.js';
import { HttpError } from '../utils/httpError.js';

const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// "scheduledDate" sorts by the real start moment (date + time).
// Priority and status sort by their rank in the lifecycle, not alphabetically.
const SORT_FIELDS = { scheduledDate: 'startAt', priority: 'priorityRank', status: 'statusRank' };

export async function listJobs(user, query) {
  const page = Math.max(parseInt(query.page) || 1, 1);
  const limit = Math.min(Math.max(parseInt(query.limit) || 10, 1), 100);

  // Archived jobs are hidden unless ?archived=true
  const match = { archived: query.archived === 'true' };

  // Text search over customer name and site address
  const q = String(query.q || '').trim().slice(0, 100);
  if (q) {
    const re = { $regex: escapeRegex(q), $options: 'i' };
    match.$or = [{ customerName: re }, { siteAddress: re }];
  }

  if (query.status) {
    const status = String(query.status);
    if (!STATUSES.includes(status)) throw new HttpError(400, `Invalid status. Use one of: ${STATUSES.join(', ')}`);
    match.status = status;
  }

  if (query.date) {
    const date = String(query.date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, 'date must look like YYYY-MM-DD');
    match.scheduledDate = date;
  }

  // Technicians only ever see their own jobs. Dispatchers may filter by technician.
  let techId = null;
  if (user.role === 'technician') {
    techId = user._id;
  } else if (query.technician) {
    if (!mongoose.isValidObjectId(String(query.technician))) throw new HttpError(400, 'Invalid technician id');
    techId = String(query.technician);
  }
  if (techId) {
    const jobIds = await Assignment.find({ technician: techId, active: true }).distinct('job');
    match._id = { $in: jobIds };
  }

  const field = SORT_FIELDS[query.sort] || 'startAt';
  const dir = query.order === 'desc' ? -1 : 1;
  const sort = { [field]: dir };
  if (field !== 'startAt') sort.startAt = 1;
  sort._id = 1; // tie-breaker, so pages never repeat or skip a job

  const [result] = await Job.aggregate([
    { $match: match },
    { $addFields: {
        priorityRank: { $indexOfArray: [PRIORITIES, '$priority'] },
        statusRank: { $indexOfArray: [STATUSES, '$status'] },
    } },
    { $sort: sort },
    { $facet: {
        rows: [{ $skip: (page - 1) * limit }, { $limit: limit }],
        total: [{ $count: 'n' }],
    } },
  ]);

  const rows = result.rows;
  const total = result.total[0]?.n ?? 0;

  // Attach the assigned technicians to each job on this page
  const assignments = await Assignment.find({ job: { $in: rows.map(j => j._id) }, active: true })
    .populate('technician', 'name');
  const byJob = new Map();
  for (const a of assignments) {
    const key = String(a.job);
    if (!byJob.has(key)) byJob.set(key, []);
    byJob.get(key).push({ _id: a.technician._id, name: a.technician.name });
  }

  const now = new Date();
  const jobs = rows.map(j => ({
    ...j,
    technicians: byJob.get(String(j._id)) || [],
    isLate: j.status !== 'Completed' && j.endAt < now,
  }));

  return { jobs, total, page, limit, totalPages: Math.ceil(total / limit) };
}