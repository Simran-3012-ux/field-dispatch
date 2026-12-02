import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../AuthContext';

function lateText(min) {
  if (min < 60) return `${min} min late`;
  const h = Math.floor(min / 60);
  return h < 24 ? `${h} h ${min % 60} min late` : `${Math.floor(h / 24)} day(s) late`;
}

export default function Alerts() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(
    () => api('/alerts').then(setData).catch(e => setError(e.message)),
    []
  );
  useEffect(() => { load(); }, [load]);

  async function dismiss(id) {
    setError('');
    try {
      await api(`/alerts/${id}/dismiss`, { method: 'POST' });
      window.dispatchEvent(new Event('alerts-changed')); // refresh the badge
      await load();
    } catch (e) { setError(e.message); }
  }

  return (
    <div className="page">
      <h2>Running-late alerts {data && <span className="tag">{data.count}</span>}</h2>
      <p className="hint">
        A job appears here when its scheduled window has passed and it is not Completed.
        A dismissed alert returns if the job is rescheduled and runs late again.
      </p>
      {error && <p className="error">{error}</p>}
      {data && data.alerts.length === 0 && <div className="card">No running-late jobs. 🎉</div>}
      {data?.alerts.map(a => (
        <div className="card row" key={a._id}>
          <div style={{ flex: 1 }}>
            <strong><Link to={`/jobs/${a._id}`}>{a.customerName}</Link></strong>{' '}
            <span className="late">{lateText(a.minutesLate)}</span>
            <p>{a.siteAddress}</p>
            <p className="hint">
              {a.scheduledDate} {a.startTime} ({a.durationMin} min) · {a.status} ·{' '}
              {a.technicians.map(t => t.name).join(', ') || 'No technician'}
            </p>
          </div>
          {user.role === 'dispatcher' && (
            <button className="secondary" onClick={() => dismiss(a._id)}>Dismiss</button>
          )}
        </div>
      ))}
    </div>
  );
}