import { HttpError } from './httpError.js';

// All scheduled times are interpreted in Asia/Kolkata (UTC+05:30, no daylight saving).
export function computeWindow(scheduledDate, startTime, durationMin) {
  const startAt = new Date(`${scheduledDate}T${startTime}:00+05:30`);
  if (isNaN(startAt)) throw new HttpError(400, 'Invalid scheduled date or start time');
  const endAt = new Date(startAt.getTime() + durationMin * 60000);
  return { startAt, endAt };
}
// Calendar date (YYYY-MM-DD) of a moment, as seen in Asia/Kolkata.
export const dateIST = d => d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

// The exact moment a given IST calendar day begins.
export const startOfDayIST = dateStr => new Date(`${dateStr}T00:00:00+05:30`);