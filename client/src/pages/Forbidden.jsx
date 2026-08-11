import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { ROLE_LABELS } from '../utils/constants';

export default function Forbidden() {
  const { user } = useAuth();

  return (
    <div className="content animate-in">
      <div className="error-page">
        {/* Big faint 403 watermark */}
        <div className="error-page__code" aria-hidden="true">403</div>

        <i className="fas fa-lock error-page__icon" />

        <h1 className="error-page__title">Access Denied</h1>
        <p className="error-page__body">
          You don't have permission to view this page.{' '}
          Your current role is{' '}
          <strong>{ROLE_LABELS[user?.role] || user?.role || 'Unknown'}</strong>.
        </p>

        <Link to="/dashboard" className="btn btn--primary btn--lg">
          <i className="fas fa-house" /> Return to Dashboard
        </Link>
      </div>
    </div>
  );
}
