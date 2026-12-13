import { Link, useLocation } from 'react-router-dom';

const RECORD_PAGES = ['/publications', '/policies', '/tech-transfer', '/commercialization', '/presentations'];

export default function ResearchOutputBackLink() {
  const { pathname, search } = useLocation();
  const returnTo = new URLSearchParams(search).get('research_return');
  if (!RECORD_PAGES.includes(pathname) || !/^\/research(?:\/hub)?(?:\?|$)/.test(returnTo || '')) return null;

  return (
    <div style={{ marginBottom: 'var(--space-4)' }}>
      <Link to={returnTo} replace className="btn btn--ghost btn--sm">
        <i className="fas fa-arrow-left" aria-hidden="true" /> Back to Research Output
      </Link>
    </div>
  );
}
