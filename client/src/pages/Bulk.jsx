import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api, downloadFile } from '../api';
import { useAuth } from '../AuthContext';

export default function Bulk() {
  const { user } = useAuth();
  const [date, setDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [techs, setTechs] = useState([]);
  const [techId, setTechId] = useState('');
  const [jobs, setJobs] = useState([]);
  const [picked, setPicked] = useState(new Set());
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const loadJobs = useCallback(() => {
    if (!date) return;
    const p = new URLSearchParams({ date, status: 'Unassigned', limit: 100, sort: 'scheduledDate' });
    api('/jobs?' + p).then(d => { setJobs(d.jobs); setPicked(new Set()); }).catch(e => setError(e.message));
  }, [date]);

  useEffect(() => {
    if (user.role === 'dispatcher') api('/users/technicians').then(d => setTechs(d.technicians)).catch(() => {});
  }, [user.role]);
  useEffect(() => { loadJobs(); }, [loadJobs]);

  if (user.role !== 'dispatcher') return <Navigate to="/jobs" replace />;

  const toggle = id => setPicked(s => {
    const n = new Set(s);
    n.has(id) ? n.delete(id) : n.add(id);
    return n;
  });
  const allPicked = jobs.length > 0 && picked.size === jobs.length;

  async function run() {
    setError(''); setResult(null); setBusy(true);
    try {
      const r = await api('/jobs/bulk-assign', {
        method: 'POST', body: { jobIds: [...picked], technicianId: techId, date },
      });
      setResult(r);
      loadJobs(); // jobs that were assigned drop out of the list
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  async function exportCsv() {
    setError('');
    try { await downloadFile(`/jobs/export?date=${date}`, `dispatch-${date}.csv`); }
    catch (e) { setError(e.message); }
  }

  return (
    <div className="page">
      <h2>Bulk assign and dispatch sheet</h2>
      {error && <p className="error">{error}</p>}

      <div className="card row">
        <label>Day <input type="date" value={date} onChange={e => { setDate(e.target.value); setResult(null); }} /></label>
        <button className="secondary" onClick={exportCsv} disabled={!date}>Download dispatch sheet (CSV)</button>
      </div>

      <h3>Unassigned jobs on {date}</h3>
      <table className="table">
        <thead>
          <tr>
            <th><input type="checkbox" checked={allPicked}
                onChange={() => setPicked(allPicked ? new Set() : new Set(jobs.map(j => j._id)))} /></th>
            <th>Customer</th><th>Address</th><th>Time</th><th>Priority</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map(j => (
            <tr key={j._id}>
              <td><input type="checkbox" checked={picked.has(j._id)} onChange={() => toggle(j._id)} /></td>
              <td>{j.customerName}</td><td>{j.siteAddress}</td>
              <td>{j.startTime} ({j.durationMin} min)</td><td>{j.priority}</td>
            </tr>
          ))}
          {jobs.length === 0 && <tr><td colSpan="5" className="center-cell">No unassigned jobs on this day.</td></tr>}
        </tbody>
      </table>

      <div className="card row">
        <label>Assign selected jobs to
          <select value={techId} onChange={e => setTechId(e.target.value)}>
            <option value="">Choose technician</option>
            {techs.map(t => <option key={t._id} value={t._id}>{t.name}</option>)}
          </select>
        </label>
        <button onClick={run} disabled={busy || picked.size === 0 || !techId}>
          {busy ? 'Assigning...' : `Assign ${picked.size} job${picked.size === 1 ? '' : 's'}`}
        </button>
      </div>

      {result && (
        <>
          <h3>
            Result: {result.summary.assigned} assigned, {result.summary.refused} refused
            {' '}(of {result.summary.requested}) for {result.technician.name}
          </h3>
          <table className="table">
            <thead><tr><th>Customer</th><th>Time</th><th>Outcome</th><th>Reason</th></tr></thead>
            <tbody>
              {result.results.map(r => (
                <tr key={r.jobId}>
                  <td>{r.customerName || '-'}</td>
                  <td>{r.startTime || '-'}</td>
                  <td className={r.outcome === 'assigned' ? 'ok' : 'bad-text'}>{r.outcome}</td>
                  <td>{r.reason || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}