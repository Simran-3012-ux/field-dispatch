import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../AuthContext';

export default function Layout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [alertCount, setAlertCount] = useState(0);

  // Refresh the badge when you change page, and every 30 seconds.
    useEffect(() => {
    let alive = true;
    const load = () =>
      api('/alerts/count').then(d => alive && setAlertCount(d.count)).catch(() => {});
    load();
    const timer = setInterval(load, 30000);
    window.addEventListener('alerts-changed', load);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener('alerts-changed', load);
    };
  }, [location.pathname]);

  return (
    <>
      <nav className="nav">
        <strong>Dispatch</strong>
        {user.role === 'dispatcher' && <NavLink to="/dashboard">Dashboard</NavLink>}
        <NavLink to="/jobs">Jobs</NavLink>
        {user.role === 'dispatcher' && <NavLink to="/bulk">Bulk &amp; export</NavLink>}
        <NavLink to="/alerts">
          Alerts {alertCount > 0 && <span className="badge">{alertCount}</span>}
        </NavLink>
        <span className="spacer" />
        <span>{user.name} ({user.role})</span>
        <button onClick={logout}>Log out</button>
      </nav>
      <Outlet />
    </>
  );
}