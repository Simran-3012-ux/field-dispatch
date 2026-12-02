import Event from '../models/Event.js';

export function logEvent(job, type, actor, data = {}) {
  return Event.create({ job, type, actor, data });
}