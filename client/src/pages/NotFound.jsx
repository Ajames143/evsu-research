import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';

export default function NotFound() {
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => { document.title = 'Page Not Found | EVSU RMEIMS'; }, []);

  return (
    <div className="animate-in">
      <div className="error-page">
        <div className="error-page__code" aria-hidden="true">404</div>

        <i className="fas fa-compass error-page__icon" style={{ color: 'var(--color-primary)' }} />

        <h1 className="error-page__title">Page Not Found</h1>
        <p className="error-page__body">
          There is no page at <code>{location.pathname}</code>. The link may be
          out of date, or the address may have a typo.
        </p>

        <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap', justifyContent: 'center' }}>
          <button type="button" className="btn btn--ghost btn--lg" onClick={() => navigate(-1)}>
            <i className="fas fa-arrow-left" /> Go Back
          </button>
          <Link to="/dashboard" className="btn btn--primary btn--lg">
            <i className="fas fa-house" /> Return to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
