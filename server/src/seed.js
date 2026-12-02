import 'dotenv/config';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import User from './models/User.js';
import Job from './models/Job.js';
import Assignment from './models/Assignment.js';
import PartUsed from './models/PartUsed.js';
import Event from './models/Event.js';
import { dateIST, startOfDayIST } from './utils/time.js';

const DAY = 24 * 60 * 60 * 1000;
const MIN = 60 * 1000;
const now = new Date();
const today = dateIST(now);
const day = n => dateIST(new Date(startOfDayIST(today).getTime() + n * DAY)); // n = days from today

await mongoose.connect(process.env.MONGODB_URI);

// Wipe everything. Event hooks block Mongoose deletes on purpose, so the seed uses
// the raw driver for events. The app itself can never do this.
await Promise.all([User, Job, Assignment, PartUsed].map(m => m.deleteMany({})));
await Event.collection.deleteMany({});

const hash = await bcrypt.hash('Password123!', 10);
const [dispatcher, ravi, meera, arjun, sana] = await User.insertMany([
  { name: 'Dana Dispatcher', email: 'dispatcher@demo.com', passwordHash: hash, role: 'dispatcher' },
  { name: 'Ravi Kumar',  email: 'ravi@demo.com',  passwordHash: hash, role: 'technician' },
  { name: 'Meera Singh', email: 'meera@demo.com', passwordHash: hash, role: 'technician' },
  { name: 'Arjun Patel', email: 'arjun@demo.com', passwordHash: hash, role: 'technician' },
  { name: 'Sana Khan',   email: 'sana@demo.com',  passwordHash: hash, role: 'technician' },
]);
const T = [ravi, meera, arjun, sana];

const events = [];
const ev = (job, type, actor, data, createdAt) =>
  events.push({ job: job._id, type, actor: actor._id, data, createdAt });

const customers = ['Asha Verma', 'Rohit Sharma', 'Neha Gupta', 'Imran Ali', 'Priya Nair', 'Vikram Rao',
  'Sunita Devi', 'Karan Mehta', 'Anjali Das', 'Farhan Sheikh', 'Pooja Iyer', 'Manoj Tiwari'];
const streets = ['MG Road', 'Station Road', 'Park Street', 'Civil Lines', 'Gandhi Nagar', 'Rapti Nagar'];
const works = ['Leaking kitchen tap', 'AC not cooling', 'Washing machine drain blocked',
  'Water heater replacement', 'Refrigerator not freezing', 'Bathroom pipe burst'];
const partNames = ['Tap washer', 'Compressor relay', 'Drain pump', 'Heating element', 'Gas refill kit', 'PVC pipe'];
let n = 0;

async function makeJob({ date, time, mins = 60, status = 'Unassigned', techs = [], priority = 'Medium',
                         archived = false, dismissedLate = false }) {
  const i = n++;
  const job = new Job({
    customerName: customers[i % customers.length],
    siteAddress: `${10 + i} ${streets[i % streets.length]}`,
    description: works[i % works.length],
    priority, status, archived,
    scheduledDate: date, startTime: time, durationMin: mins,
    createdBy: dispatcher._id,
  });
  await job.validate(); // computes startAt / endAt

  const completedAt = new Date(Math.min(job.endAt.getTime(), now.getTime()));
  if (status === 'Completed') {
    job.completionNote = `Work finished: ${works[i % works.length].toLowerCase()} resolved.`;
    job.completedAt = completedAt;
  }
  if (dismissedLate) job.lateDismissedForEndAt = job.endAt;
  await job.save();

  const t0 = new Date(job.startAt.getTime() - 2 * DAY);
  ev(job, 'created', dispatcher, { customerName: job.customerName }, t0);

  for (const tech of techs) {
    await Assignment.create({ job: job._id, technician: tech._id, assignedBy: dispatcher._id });
    ev(job, 'assigned', dispatcher, { technician: tech._id, technicianName: tech.name }, new Date(t0.getTime() + 60 * MIN));
  }
  if (techs.length) {
    ev(job, 'status_changed', dispatcher, { from: 'Unassigned', to: 'Assigned' }, new Date(t0.getTime() + 61 * MIN));
  }

  const chain = ['En Route', 'On Site', 'Completed'];
  const reached = chain.slice(0, chain.indexOf(status) + 1);
  let prev = 'Assigned';
  reached.forEach((s, k) => {
    ev(job, 'status_changed', techs[0] || dispatcher, { from: prev, to: s },
       new Date(job.startAt.getTime() + k * 20 * MIN));
    prev = s;
  });

  if (status === 'Completed') {
    const parts = [{ partName: partNames[i % partNames.length], quantity: 1 + (i % 3) }];
    for (const p of parts) {
      await PartUsed.create({ job: job._id, ...p, recordedBy: techs[0]._id });
      ev(job, 'part_added', techs[0], p, new Date(completedAt.getTime() - 5 * MIN));
    }
    ev(job, 'completed', techs[0], { note: job.completionNote, parts }, completedAt);
  }
  if (archived) ev(job, 'archived', dispatcher, {}, new Date());
  return job;
}

// 1. Completed jobs over the last 10 days (fills the 14-day chart)
for (let d = 1; d <= 10; d++) {
  await makeJob({ date: day(-d), time: '09:00', status: 'Completed', techs: [T[d % 4]] });
  if (d % 3 !== 0) await makeJob({ date: day(-d), time: '13:00', status: 'Completed', techs: [T[(d + 1) % 4]] });
}
await makeJob({ date: day(-2), time: '16:00', status: 'Completed', techs: [meera], priority: 'High' });

// 2. Running late (past window, not completed)
await makeJob({ date: day(-1), time: '15:00', mins: 90, status: 'On Site', techs: [arjun], priority: 'Emergency' });
await makeJob({ date: day(-2), time: '10:00', status: 'Assigned', techs: [meera], priority: 'High' });
await makeJob({ date: day(-1), time: '11:00', status: 'En Route', techs: [sana], dismissedLate: true }); // dismissed alert

// 3. Today
await makeJob({ date: day(0), time: '00:30', status: 'Completed', techs: [ravi] });
await makeJob({ date: day(0), time: '01:30', status: 'Completed', techs: [meera], priority: 'High' });
await makeJob({ date: day(0), time: '02:30', mins: 90, status: 'On Site', techs: [arjun] }); // late after 04:00 IST
await makeJob({ date: day(0), time: '14:00', status: 'En Route', techs: [sana] });
await makeJob({ date: day(0), time: '16:00', status: 'Assigned', techs: [ravi], priority: 'Emergency' });
await makeJob({ date: day(0), time: '18:00', status: 'Unassigned' });
await makeJob({ date: day(0), time: '18:30', status: 'Unassigned', priority: 'High' }); // overlaps the one above

// 4. Tomorrow: unassigned jobs for the bulk-assign demo (first two overlap on purpose)
await makeJob({ date: day(1), time: '09:00', status: 'Unassigned' });
await makeJob({ date: day(1), time: '09:30', status: 'Unassigned', priority: 'High' });
await makeJob({ date: day(1), time: '10:30', status: 'Unassigned' });
await makeJob({ date: day(1), time: '13:00', status: 'Unassigned', priority: 'Emergency' });
await makeJob({ date: day(1), time: '15:00', mins: 120, status: 'Assigned', techs: [ravi, meera] }); // two technicians

// 5. Later this week
await makeJob({ date: day(2), time: '10:00', status: 'Assigned', techs: [arjun] });
await makeJob({ date: day(3), time: '11:00', status: 'Unassigned' });

// 6. Archived
await makeJob({ date: day(2), time: '16:00', status: 'Unassigned', archived: true });
await makeJob({ date: day(-3), time: '17:00', status: 'Unassigned', archived: true });

await Event.insertMany(events); // insertMany skips the update/delete hooks, so this is allowed

console.log(`Seeded ${await User.countDocuments()} users, ${await Job.countDocuments()} jobs, ` +
            `${await PartUsed.countDocuments()} parts, ${events.length} timeline events`);
await mongoose.disconnect();