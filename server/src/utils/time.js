import { HttpError } from './httpError.js';

// All scheduled times are interpreted in Asia/Kolkata (UTC+05:30, no daylight saving).
export function computeWindow(scheduledDate, startTime, durationMin) {
  const startAt = new Date(`${scheduledDate}T${startTime}:00+05:30`);
  if (isNaN(startAt)) throw new HttpError(400, 'Invalid scheduled date or start time');
  const endAt = new Date(startAt.getTime() + durationMin * 60000);
  return { startAt, endAt };
}