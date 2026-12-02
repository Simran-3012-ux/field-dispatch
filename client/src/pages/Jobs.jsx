import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../AuthContext';

const STATUSES = ['Unassigned', 'Assigned', 'En Route', 'On Site', 'Completed'];

export default function Jobs() {
  const { user } = useAuth();
  const isDispatcher = user.role === 'dispatcher';

  const [search, setSearch] = useState('');   // what is typed
  const [q, setQ] = useState('');             // what is sent (after a short pause)
  const [filters, setFilters] = useState({
    status: '', date: '', technician: '', sort: 'scheduledDate', order: 'asc', archived: false,
  });
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [techs, setTechs] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  // Wait 300 ms after typing stops, so we don't call the server on every key.
  useEffect(() => {
    const t = setTimeout(() => { setQ(search); setPage(1); }, 300);
    return () => clearTimeout(t);
  }, [search]);

  // Dispatchers get a technician dropdown.
  useEffect(() => {
    if (isDispatcher) api('/users/technicians').then(d => setTechs(d.technicians)).catch(() => {});
  }, [isDispatcher]);

  // Ask the server for the current page whenever a filter or the page changes.
  useEffect(() => {
    let alive = true;
    const params = new URLSearchParams({
      page, limit: 10, sort: filters.sort, order: filters.order,
    });
    if (q) params.set('q', q);
    if (filters.status) params.set('status', filters.status);
    if (filters.date) params.set('date', filters.date);
    if (filters.technician) params.set('technician', filters.technician);
    if (filters.archived) params.set('archived', 'true');

    setLoading(true);
    api('/jobs?' + params)
      .then(d => { if (alive) { setData(d); setError(''); } })
      .catch(e => alive && setError(e.message))
      .finally(() => alive && setLoading(false));
    return () => { alive = false; };
  }, [q, filters, page]);

  function setFilter(key, value) {
    setFilters(f => ({ ...f, [key]: value }));
    setPage(1);
  }

  function clearAll() {
    setSearch(''); setQ('');
    setFilters({ status: '', date: '', technician: '', sort: 'scheduledDate', order: 'asc', archived: false });
    setPage(1);
  }

  return (
    <div className="page">
      <div className="row">
      <h2>{isDispatcher ? 'Dispatch queue' : 'My jobs'}</h2>
      <span className="spacer" />
      {isDispatcher && <Link to="/jobs/new"><button>New job</button></Link>}
    </div>

      <div className="filters">
        <input placeholder="Search customer or address" value={search}
               onChange={e => setSearch(e.target.value)} />
        <select value={filters.status} onChange={e => setFilter('status', e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map(s => <option key={s}>{s}</option>)}
        </select>
        <input type="date" value={filters.date} onChange={e => setFilter('date', e.target.value)} />
        {isDispatcher && (
          <select value={filters.technician} onChange={e => setFilter('technician', e.target.value)}>
            <option value="">All technicians</option>
            {techs.map(t => <option key={t._id} value={t._id}>{t.name}</option>)}
          </select>
        )}
        <select value={filters.sort} onChange={e => setFilter('sort', e.target.value)}>
          <option value="scheduledDate">Sort: date</option>
          <option value="priority">Sort: priority</option>
          <option value="status">Sort: status</option>
        </select>
        <select value={filters.order} onChange={e => setFilter('order', e.target.value)}>
          <option value="asc">Ascending</option>
          <option value="desc">Descending</option>
        </select>
        {isDispatcher && (
          <label className="inline">
            <input type="checkbox" checked={filters.archived}
                   onChange={e => setFilter('archived', e.target.checked)} /> Archived
          </label>
        )}
        <button className="secondary" onClick={clearAll}>Clear</button>
      </div>

      {error && <p className="error">{error}</p>}

      <table className="table">
        <thead>
          <tr>
            <th>Customer</th><th>Address</th><th>Date</th><th>Time</th>
            <th>Priority</th><th>Technician</th><th>Status</th>
          </tr>
        </thead>
        <tbody>
          {data?.jobs.map(j => (
            <tr key={j._id}>
              <td><Link to={`/jobs/${j._id}`}>{j.customerName}</Link></td>
              <td>{j.siteAddress}</td>
              <td>{j.scheduledDate}</td>
              <td>{j.startTime} ({j.durationMin} min)</td>
              <td>{j.priority}</td>
              <td>{j.technicians.map(t => t.name).join(', ') || '-'}</td>
              <td>
                {j.status} {j.isLate && <span className="late">LATE</span>}
              </td>
            </tr>
          ))}
          {data && data.jobs.length === 0 && (
            <tr><td colSpan="7" className="center-cell">No jobs match.</td></tr>
          )}
        </tbody>
      </table>

      {data && (
        <div className="pager">
          <span>{data.total} matching job{data.total === 1 ? '' : 's'}</span>
          <span className="spacer" />
          <button className="secondary" disabled={page <= 1 || loading}
                  onClick={() => setPage(p => p - 1)}>Previous</button>
          <span>Page {data.totalPages === 0 ? 0 : page} of {data.totalPages}</span>
          <button className="secondary" disabled={page >= data.totalPages || loading}
                  onClick={() => setPage(p => p + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}