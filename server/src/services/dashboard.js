import Job, { STATUSES } from '../models/Job.js';
import User from '../models/User.js';
import Assignment from '../models/Assignment.js';
import { lateFilter } from './alerts.js';
import { dateIST, startOfDayIST } from '../utils/time.js';

const DAY = 24 * 60 * 60 * 1000;

export async function getDashboard(user) {
  const today = dateIST(new Date());
  const dayStart = startOfDayIST(today);
  const dayEnd = new Date(dayStart.getTime() + DAY);
  const chartStart = new Date(dayStart.getTime() - 13 * DAY); // today + 13 days back = 14 days

  const [scheduledToday, completedToday, runningLate, unassigned, statusRows, techRows, techs, doneRows] =
    await Promise.all([
      Job.countDocuments({ scheduledDate: today, archived: false }),
      Job.countDocuments({ status: 'Completed', completedAt: { $gte: dayStart, $lt: dayEnd } }),
      // The headline counts ALL late jobs, even ones whose alert was dismissed.
      Job.countDocuments(await lateFilter(user, { includeDismissed: true })),
      Job.countDocuments({ status: 'Unassigned', archived: false }),

      Job.aggregate([{ $match: { archived: false } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),

      Assignment.aggregate([
        { $match: { active: true } },
        { $lookup: { from: Job.collection.name, localField: 'job', foreignField: '_id', as: 'j' } },
        { $unwind: '$j' },
        { $match: { 'j.archived': false } },
        { $group: {
            _id: '$technician',
            total: { $sum: 1 },
            open: { $sum: { $cond: [{ $ne: ['$j.status', 'Completed'] }, 1, 0] } },
        } },
      ]),

      User.find({ role: 'technician' }).select('name').sort('name'),

      Job.aggregate([
        { $match: { status: 'Completed', completedAt: { $gte: chartStart, $lt: dayEnd } } },
        { $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$completedAt', timezone: 'Asia/Kolkata' } },
            n: { $sum: 1 },
        } },
      ]),
    ]);

  const statusMap = new Map(statusRows.map(r => [r._id, r.n]));
  const byStatus = STATUSES.map(status => ({ status, count: statusMap.get(status) || 0 }));

  const techMap = new Map(techRows.map(r => [String(r._id), r]));
  const byTechnician = techs.map(t => {
    const r = techMap.get(String(t._id));
    return { technicianId: t._id, name: t.name, total: r?.total || 0, open: r?.open || 0 };
  });

  // Every one of the 14 days appears, with 0 where nothing was completed.
  const doneMap = new Map(doneRows.map(r => [r._id, r.n]));
  const completedPerDay = [];
  for (let i = 13; i >= 0; i--) {
    const date = dateIST(new Date(dayStart.getTime() - i * DAY));
    completedPerDay.push({ date, count: doneMap.get(date) || 0 });
  }

  return {
    today,
    headline: { scheduledToday, completedToday, runningLate, unassigned },
    byStatus,
    byTechnician,
    completedPerDay,
  };
}