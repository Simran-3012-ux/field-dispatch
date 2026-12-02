import Job from '../models/Job.js';
import Assignment from '../models/Assignment.js';
import { HttpError } from '../utils/httpError.js';

// Show times in the same fixed timezone the schedule uses (Asia/Kolkata).
const hhmm = d => d.toLocaleTimeString('en-GB', {
  timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

// Quote every cell. A cell starting with = + - @ could run as a formula in Excel,
// so we put an apostrophe in front of it (CSV injection protection).
function cell(value) {
  let s = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return `"${s.replace(/"/g, '""')}"`;
}

export async function buildDispatchCsv(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) throw new HttpError(400, 'date must look like YYYY-MM-DD');

  const jobs = await Job.find({ scheduledDate: date, archived: false }).sort({ startAt: 1, _id: 1 });
  const assignments = await Assignment.find({ job: { $in: jobs.map(j => j._id) }, active: true })
    .populate('technician', 'name');

  const techsByJob = new Map();
  for (const a of assignments) {
    const key = String(a.job);
    if (!techsByJob.has(key)) techsByJob.set(key, []);
    techsByJob.get(key).push(a.technician.name);
  }

  const header = ['Date', 'Customer', 'Site address', 'Technician', 'Start', 'End', 'Duration (min)', 'Priority', 'Status'];
  const lines = [header.map(cell).join(',')];
  for (const j of jobs) {
    lines.push([
      j.scheduledDate, j.customerName, j.siteAddress,
      (techsByJob.get(String(j._id)) || []).join('; ') || 'Unassigned',
      j.startTime, hhmm(j.endAt), j.durationMin, j.priority, j.status,
    ].map(cell).join(','));
  }
  // \uFEFF lets Excel read the file as UTF-8
  return '\uFEFF' + lines.join('\r\n') + '\r\n';
}