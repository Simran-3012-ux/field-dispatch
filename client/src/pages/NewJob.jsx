import { Navigate, useNavigate } from 'react-router-dom';
import { api } from '../api';
import { useAuth } from '../AuthContext';
import JobForm from '../components/JobForm';

export default function NewJob() {
  const { user } = useAuth();
  const navigate = useNavigate();
  if (user.role !== 'dispatcher') return <Navigate to="/jobs" replace />;

  async function create(body) {
    const d = await api('/jobs', { method: 'POST', body });
    navigate(`/jobs/${d.job._id}`);
  }

  return (
    <div className="page">
      <h2>New job</h2>
      <JobForm onSubmit={create} submitLabel="Create job" />
    </div>
  );
}