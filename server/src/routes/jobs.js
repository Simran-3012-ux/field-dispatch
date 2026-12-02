import { Router } from 'express';
import Job from '../models/Job.js';
import Assignment from '../models/Assignment.js';
import PartUsed from '../models/PartUsed.js';
import Event from '../models/Event.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { getJobForUser } from '../services/access.js';
import { logEvent } from '../services/events.js';
import { HttpError } from '../utils/httpError.js';
import { assignTechnician, unassignTechnician, findConflict, describeConflict } from '../services/assignments.js';
import { changeStatus } from '../services/lifecycle.js';
import { listJobs } from '../services/jobList.js';
import { bulkAssign } from '../services/bulkAssign.js';
import { buildDispatchCsv } from '../services/dispatchSheet.js';

const router = Router();
router.use(authenticate);

// Only these fields can be set from a request. Status, archived, etc. can never be sent by a client.
const DETAIL_FIELDS = [
  'customerName', 'siteAddress', 'description', 'priority',
  'scheduledDate', 'startTime', 'durationMin',
];
const pick = (obj, keys) =>
  Object.fromEntries(keys.filter(k => obj[k] !== undefined).map(k => [k, obj[k]]));

// Create a job (dispatcher only)
router.post('/', requireRole('dispatcher'), async (req, res, next) => {
  try {
    const job = await Job.create({ ...pick(req.body, DETAIL_FIELDS), createdBy: req.user._id });
    await logEvent(job._id, 'created', req.user._id, { customerName: job.customerName });
    res.status(201).json({ job });
  } catch (err) { next(err); }
});
// Download one day's dispatch sheet as CSV (dispatcher only)
router.get('/export', requireRole('dispatcher'), async (req, res, next) => {
  try {
    const csv = await buildDispatchCsv(req.query.date);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="dispatch-${req.query.date}.csv"`);
    res.send(csv);
  } catch (err) { next(err); }
});

// Assign many unassigned jobs of one day to one technician (dispatcher only)
router.post('/bulk-assign', requireRole('dispatcher'), async (req, res, next) => {
  try {
    const { jobIds, technicianId, date } = req.body;
    res.json(await bulkAssign(jobIds, technicianId, date, req.user));
  } catch (err) { next(err); }
});
// List jobs: search, filters, sorting, pagination (technicians see only their own)
router.get('/', async (req, res, next) => {
  try {
    res.json(await listJobs(req.user, req.query));
  } catch (err) { next(err); }
});
// Open one job with technicians, parts and timeline
router.get('/:id', async (req, res, next) => {
  try {
    const job = await getJobForUser(req.user, req.params.id);
    const [assignments, parts, events] = await Promise.all([
      Assignment.find({ job: job._id, active: true }).populate('technician', 'name email'),
      PartUsed.find({ job: job._id }).populate('recordedBy', 'name').sort('createdAt'),
      Event.find({ job: job._id }).populate('actor', 'name role').sort('createdAt'),
    ]);
    res.json({ job, technicians: assignments.map(a => a.technician), parts, events });
  } catch (err) { next(err); }
});

// Edit details (dispatcher only). Technicians are NOT changed here, only through assignment.
// Edit details (dispatcher only). Technicians are NOT changed here, only through assignment.
router.patch('/:id', requireRole('dispatcher'), async (req, res, next) => {
  try {
    const job = await getJobForUser(req.user, req.params.id);
    if (job.status === 'Completed') throw new HttpError(409, 'Completed jobs cannot be edited');

    const windowOf = j => ({ scheduledDate: j.scheduledDate, startTime: j.startTime, durationMin: j.durationMin });
    const before = windowOf(job);
    job.set(pick(req.body, DETAIL_FIELDS));
    await job.validate(); // recalculates startAt/endAt
    const after = windowOf(job);
    const changed = JSON.stringify(before) !== JSON.stringify(after);

    if (changed) {
      const assigned = await Assignment.find({ job: job._id, active: true }).populate('technician', 'name');
      for (const a of assigned) {
        const conflict = await findConflict(a.technician._id, job);
        if (conflict) {
          throw new HttpError(409, `Cannot reschedule: ${a.technician.name} ${describeConflict(conflict)}`);
        }
      }
    }

    await job.save();
    if (changed) {
      await logEvent(job._id, 'rescheduled', req.user._id, { from: before, to: after });
    }
    res.json({ job });
  } catch (err) { next(err); }
});

// Archive and restore (dispatcher only)
router.post('/:id/archive', requireRole('dispatcher'), async (req, res, next) => {
  try {
    const job = await getJobForUser(req.user, req.params.id);
    if (job.archived) throw new HttpError(409, 'Job is already archived');
    job.archived = true;
    await job.save();
    await logEvent(job._id, 'archived', req.user._id);
    res.json({ job });
  } catch (err) { next(err); }
});

router.post('/:id/restore', requireRole('dispatcher'), async (req, res, next) => {
  try {
    const job = await getJobForUser(req.user, req.params.id);
    if (!job.archived) throw new HttpError(409, 'Job is not archived');
    job.archived = false;
    await job.save();
    await logEvent(job._id, 'restored', req.user._id);
    res.json({ job });
  } catch (err) { next(err); }
});

// Add a part line (dispatcher, or the technician assigned to this job)
router.post('/:id/parts', async (req, res, next) => {
  try {
    const job = await getJobForUser(req.user, req.params.id);
    if (job.status === 'Completed') throw new HttpError(409, 'Parts cannot be added after the job is completed');

    const part = await PartUsed.create({
      job: job._id,
      partName: req.body.partName,
      quantity: req.body.quantity,
      recordedBy: req.user._id,
    });
    await logEvent(job._id, 'part_added', req.user._id, { partName: part.partName, quantity: part.quantity });
    res.status(201).json({ part });
  } catch (err) { next(err); }
});

// Add a note (dispatcher, or the technician assigned to this job)
router.post('/:id/notes', async (req, res, next) => {
  try {
    const job = await getJobForUser(req.user, req.params.id);
    const text = (req.body.text || '').trim();
    if (!text) throw new HttpError(400, 'Note text is required');
    if (text.length > 1000) throw new HttpError(400, 'Note must be 1000 characters or fewer');
    await logEvent(job._id, 'note', req.user._id, { text });
    res.status(201).json({ ok: true });
  } catch (err) { next(err); }
});
// Assign a technician (dispatcher only)
router.post('/:id/assignments', requireRole('dispatcher'), async (req, res, next) => {
  try {
    const job = await assignTechnician(req.params.id, req.body.technicianId, req.user);
    res.status(201).json({ job });
  } catch (err) { next(err); }
});

// Remove a technician (dispatcher only)
router.delete('/:id/assignments/:technicianId', requireRole('dispatcher'), async (req, res, next) => {
  try {
    const job = await unassignTechnician(req.params.id, req.params.technicianId, req.user);
    res.json({ job });
  } catch (err) { next(err); }
});

// Move a job forward (the assigned technician, or a dispatcher)
router.post('/:id/status', async (req, res, next) => {
  try {
    const job = await getJobForUser(req.user, req.params.id);
    const updated = await changeStatus(job, req.body.status, req.body, req.user);
    res.json({ job: updated });
  } catch (err) { next(err); }
});

export default router;