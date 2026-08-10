import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { ROLE_LABELS } from '../utils/constants';

export default function Forbidden() {
  const { user } = useAuth();
  
  return (
    <div style={{
      display: 'flex', flexDirection: 'column', alignItems: 'center', 
      justifyContent: 'center', height: '100%', minHeight: '60vh',
      textAlign: 'center', padding: '2rem'
    }}>
      <div style={{ fontSize: '4rem', color: 'var(--color-danger)', marginBottom: '1rem' }}>
        <i className="fas fa-lock" />
      </div>
      <h1 style={{ fontSize: '2rem', marginBottom: '0.5rem', color: 'var(--text-main)' }}>
        Access Denied
      </h1>
      <p style={{ color: 'var(--text-muted)', marginBottom: '2rem', maxWidth: 400 }}>
        You don't have permission to access this page. Your current role is{' '}
        <strong>{ROLE_LABELS[user?.role] || user?.role || 'Unknown'}</strong>.
      </p>
      <Link to="/dashboard" className="btn btn--primary">
        Return to Dashboard
      </Link>
    </div>
  );
}
