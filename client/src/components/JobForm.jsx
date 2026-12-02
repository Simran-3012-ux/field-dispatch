import { useState } from 'react';

const PRIORITIES = ['Low', 'Medium', 'High', 'Emergency'];
const FIELDS = ['customerName', 'siteAddress', 'description', 'priority', 'scheduledDate', 'startTime', 'durationMin'];

export default function JobForm({ initial = {}, onSubmit, submitLabel }) {
  const [f, setF] = useState(() => {
    const start = { customerName: '', siteAddress: '', description: '', priority: 'Medium',
                    scheduledDate: '', startTime: '09:00', durationMin: 60 };
    for (const k of FIELDS) if (initial[k] !== undefined) start[k] = initial[k];
    return start;
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = k => e => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await onSubmit({ ...f, durationMin: Number(f.durationMin) });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="card">
      <label>Customer name <input value={f.customerName} onChange={set('customerName')} required /></label>
      <label>Site address <input value={f.siteAddress} onChange={set('siteAddress')} required /></label>
      <label>Description <textarea rows="3" value={f.description} onChange={set('description')} required /></label>
      <div className="row">
        <label>Priority
          <select value={f.priority} onChange={set('priority')}>
            {PRIORITIES.map(p => <option key={p}>{p}</option>)}
          </select>
        </label>
        <label>Date <input type="date" value={f.scheduledDate} onChange={set('scheduledDate')} required /></label>
        <label>Start time <input type="time" value={f.startTime} onChange={set('startTime')} required /></label>
        <label>Duration (min)
          <input type="number" min="15" max="1440" value={f.durationMin} onChange={set('durationMin')} required />
        </label>
      </div>
      {error && <p className="error">{error}</p>}
      <button disabled={busy}>{busy ? 'Saving...' : submitLabel}</button>
    </form>
  );
}