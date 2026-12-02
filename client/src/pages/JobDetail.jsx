import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import JobForm from '../components/JobForm';

const NEXT = { 'Assigned': 'En Route', 'En Route': 'On Site', 'On Site': 'Completed' };

function describe(e) {
  const d = e.data || {};
  switch (e.type) {
    case 'created': return 'Job created';
    case 'status_changed': return `Status changed: ${d.from} → ${d.to}`;
    case 'assigned': return `Assigned ${d.technicianName || 'a technician'}`;
    case 'unassigned': return `Unassigned ${d.technicianName || 'a technician'}`;
    case 'note': return `Note: ${d.text}`;
    case 'part_added': return `Part added: ${d.partName} × ${d.quantity}`;
    case 'completed':
      return `Completed. Note: ${d.note}. Parts: ${(d.parts || []).map(p => `${p.partName} × ${p.quantity}`).join(', ')}`;
    case 'rescheduled':
      return `Rescheduled: ${d.from?.scheduledDate} ${d.from?.startTime} → ${d.to?.scheduledDate} ${d.to?.startTime}`;
    case 'archived': return 'Job archived';
    case 'restored': return 'Job restored';
    default: return e.type;
  }
}

export default function JobDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const isDispatcher = user.role === 'dispatcher';

  const [data, setData] = useState(null);
  const [techs, setTechs] = useState([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [pickTech, setPickTech] = useState('');
  const [completionNote, setCompletionNote] = useState('');
  const [part, setPart] = useState({ partName: '', quantity: 1 });
  const [note, setNote] = useState('');

  const load = useCallback(
    () => api(`/jobs/${id}`).then(setData).catch(e => setError(e.message)),
    [id]
  );

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (isDispatcher) api('/users/technicians').then(d => setTechs(d.technicians)).catch(() => {});
  }, [isDispatcher]);

  // Run an action, show the server's error if it refuses, then reload.
  async function act(fn) {
    setError('');
    try { await fn(); await load(); } catch (e) { setError(e.message); }
  }

  if (!data) return <div className="page">{error ? <p className="error">{error}</p> : 'Loading...'}</div>;

  const { job, technicians, parts, events } = data;
  const next = NEXT[job.status];
  const isLate = job.status !== 'Completed' && new Date(job.endAt) < new Date();
  const unassignedTechs = techs.filter(t => !technicians.some(a => a._id === t._id));

  return (
    <div className="page">
      <p><Link to="/jobs">← Back to jobs</Link></p>
      <h2>
        {job.customerName} <span className="tag">{job.status}</span>
        {isLate && <span className="late">LATE</span>}
        {job.archived && <span className="tag">Archived</span>}
      </h2>
      {error && <p className="error">{error}</p>}

      {editing ? (
        <JobForm
          initial={job}
          submitLabel="Save changes"
          onSubmit={async body => {
            await api(`/jobs/${id}`, { method: 'PATCH', body });
            setEditing(false);
            await load();
          }}
        />
      ) : (
        <div className="card">
          <p><strong>Address:</strong> {job.siteAddress}</p>
          <p><strong>Work:</strong> {job.description}</p>
          <p><strong>Priority:</strong> {job.priority}</p>
          <p><strong>Scheduled:</strong> {job.scheduledDate} at {job.startTime} for {job.durationMin} min</p>
          {job.completionNote && <p><strong>Completion note:</strong> {job.completionNote}</p>}
          {isDispatcher && job.status !== 'Completed' && (
            <button className="secondary" onClick={() => setEditing(true)}>Edit details</button>
          )}{' '}
          {isDispatcher && (job.archived
            ? <button className="secondary" onClick={() => act(() => api(`/jobs/${id}/restore`, { method: 'POST' }))}>Restore</button>
            : <button className="secondary" onClick={() => act(() => api(`/jobs/${id}/archive`, { method: 'POST' }))}>Archive</button>)}
        </div>
      )}
      {editing && <button className="secondary" onClick={() => setEditing(false)}>Cancel editing</button>}

      <h3>Technicians</h3>
      <div className="card">
        {technicians.length === 0 && <p>No technician assigned.</p>}
        {technicians.map(t => (
          <p key={t._id}>
            {t.name}{' '}
            {isDispatcher && job.status !== 'Completed' && (
              <button className="secondary"
                onClick={() => act(() => api(`/jobs/${id}/assignments/${t._id}`, { method: 'DELETE' }))}>
                Remove
              </button>
            )}
          </p>
        ))}
        {isDispatcher && job.status !== 'Completed' && (
          <div className="row">
            <select value={pickTech} onChange={e => setPickTech(e.target.value)}>
              <option value="">Choose technician</option>
              {unassignedTechs.map(t => <option key={t._id} value={t._id}>{t.name}</option>)}
            </select>
            <button disabled={!pickTech}
              onClick={() => act(async () => {
                await api(`/jobs/${id}/assignments`, { method: 'POST', body: { technicianId: pickTech } });
                setPickTech('');
              })}>
              Assign
            </button>
          </div>
        )}
      </div>

      {next && !job.archived && (
        <>
          <h3>Progress</h3>
          <div className="card">
            {next === 'Completed' ? (
              <>
                <label>Completion note
                  <textarea rows="2" value={completionNote} onChange={e => setCompletionNote(e.target.value)} />
                </label>
                <button onClick={() => act(() =>
                  api(`/jobs/${id}/status`, { method: 'POST', body: { status: 'Completed', completionNote } }))}>
                  Complete job
                </button>
                <p className="hint">Needs a completion note and at least one part used.</p>
              </>
            ) : (
              <button onClick={() => act(() => api(`/jobs/${id}/status`, { method: 'POST', body: { status: next } }))}>
                Mark as {next}
              </button>
            )}
          </div>
        </>
      )}

      <h3>Parts used</h3>
      <div className="card">
        {parts.length === 0 && <p>No parts recorded.</p>}
        <ul>
          {parts.map(p => <li key={p._id}>{p.partName} × {p.quantity} <span className="hint">(by {p.recordedBy?.name})</span></li>)}
        </ul>
        {job.status !== 'Completed' && (
          <form className="row" onSubmit={e => {
            e.preventDefault();
            act(async () => {
              await api(`/jobs/${id}/parts`, { method: 'POST', body: { partName: part.partName, quantity: Number(part.quantity) } });
              setPart({ partName: '', quantity: 1 });
            });
          }}>
            <input placeholder="Part name" value={part.partName}
                   onChange={e => setPart({ ...part, partName: e.target.value })} required />
            <input type="number" min="1" value={part.quantity}
                   onChange={e => setPart({ ...part, quantity: e.target.value })} required />
            <button>Add part</button>
          </form>
        )}
      </div>

      <h3>Add a note</h3>
      <form className="card row" onSubmit={e => {
        e.preventDefault();
        act(async () => { await api(`/jobs/${id}/notes`, { method: 'POST', body: { text: note } }); setNote(''); });
      }}>
        <input placeholder="Write a note" value={note} onChange={e => setNote(e.target.value)} required />
        <button>Add note</button>
      </form>

      <h3>Timeline</h3>
      <div className="card">
        <ul className="timeline">
          {events.map(e => (
            <li key={e._id}>
              <span className="hint">{new Date(e.createdAt).toLocaleString()} · {e.actor?.name}</span>
              <div>{describe(e)}</div>
            </li>
          ))}
        </ul>
        <p className="hint">The timeline is permanent. It cannot be edited or deleted by anyone.</p>
      </div>
    </div>
  );
}