// Runs one task at a time per key. Used so two simultaneous assignments for the
// same technician cannot both pass the overlap check. Works for a single server instance.
const tails = new Map();

export async function withLock(key, fn) {
  const prev = tails.get(key) || Promise.resolve();
  let release;
  const next = new Promise(resolve => { release = resolve; });
  const tail = prev.then(() => next);
  tails.set(key, tail);
  await prev;
  try {
    return await fn();
  } finally {
    release();
    if (tails.get(key) === tail) tails.delete(key);
  }
}