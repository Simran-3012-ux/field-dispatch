import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../AuthContext';

export default function Dashboard() {
  const { user } = useAuth();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (user.role === 'dispatcher') api('/dashboard').then(setD).catch(e => setError(e.message));
  }, [user.role]);

  if (user.role !== 'dispatcher') return <Navigate to="/jobs" replace />;
  if (error) return <div className="page"><p className="error">{error}</p></div>;
  if (!d) return <div className="page">Loading...</div>;

  const h = d.headline;
  const max = Math.max(1, ...d.completedPerDay.map(x => x.count));

  return (
    <div className="page">
      <h2>Dashboard <span className="hint">({d.today})</span></h2>

      <div className="stats">
        <div className="stat"><b>{h.scheduledToday}</b>Scheduled today</div>
        <div className="stat"><b>{h.completedToday}</b>Completed today</div>
        <div className={`stat ${h.runningLate > 0 ? 'bad' : ''}`}><b>{h.runningLate}</b>Running late</div>
        <div className="stat"><b>{h.unassigned}</b>Unassigned</div>
      </div>

      <div className="two">
        <div>
          <h3>Jobs by status</h3>
          <table className="table">
            <thead><tr><th>Status</th><th>Jobs</th></tr></thead>
            <tbody>
              {d.byStatus.map(s => <tr key={s.status}><td>{s.status}</td><td>{s.count}</td></tr>)}
            </tbody>
          </table>
        </div>
        <div>
          <h3>Jobs by technician</h3>
          <table className="table">
            <thead><tr><th>Technician</th><th>Open</th><th>Total</th></tr></thead>
            <tbody>
              {d.byTechnician.map(t => (
                <tr key={t.technicianId}><td>{t.name}</td><td>{t.open}</td><td>{t.total}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <h3>Jobs completed per day (last 14 days)</h3>
      <div className="card chart">
        {d.completedPerDay.map(x => (
          <div className="col" key={x.date} title={`${x.date}: ${x.count}`}>
            <span className="val">{x.count}</span>
            <div className="bar" style={{ height: `${(x.count / max) * 100}%` }} />
            <span className="lbl">{x.date.slice(5)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}