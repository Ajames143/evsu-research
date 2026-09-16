import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';
import Policies from './Policies.jsx';
import TechTransfer from './TechTransfer.jsx';
import FundingOpportunities from './proposals/FundingOpportunities.jsx';
import PublicationList from './publications/PublicationList.jsx';
import Commercialization from './publications/Commercialization.jsx';
import Presentations from './publications/Presentations.jsx';

/**
 * Single shell for everything that used to be a separate link under the Plans
 * sidebar dropdown. The view is picked from one select instead of six nav
 * items; each option renders the same page component the old route did, so the
 * standalone routes (/policies, /publications, …) keep working unchanged.
 *
 * The choice lives in `?view=` so it survives a reload and the browser's back
 * button, and so the sidebar can deep-link straight into one view.
 */
const VIEWS = [
  { key: 'policies',       label: 'Policies',              icon: 'fa-gavel',              Component: Policies },
  { key: 'tech-transfer',  label: 'Technology Transfer',   icon: 'fa-lightbulb',          Component: TechTransfer },
  { key: 'funding',        label: 'Funding Opportunities', icon: 'fa-hand-holding-dollar', Component: FundingOpportunities, roles: ['admin', 'coordinator', 'director', 'executive'] },
  { key: 'publication',    label: 'Publication',           icon: 'fa-book',               Component: PublicationList },
  { key: 'commercialization', label: 'Commercialization',  icon: 'fa-store',              Component: Commercialization },
  { key: 'presentation',   label: 'Presentation',          icon: 'fa-chalkboard',         Component: Presentations },
];

export default function Plans() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const allowed = VIEWS.filter(v => !v.roles || v.roles.includes(user?.role));
  const requested = searchParams.get('view');
  const active = allowed.find(v => v.key === requested) || allowed[0];
  const ActiveView = active.Component;

  const changeView = (key) => {
    setSearchParams({ view: key }, { replace: true });
  };

  return (
    <div className="animate-in">
      <div className="cluster" style={{ gap: 12, padding: '24px 32px 0', alignItems: 'center' }}>
        <span style={{
          fontSize: 'var(--text-xs)', fontWeight: 700, letterSpacing: '0.06em',
          textTransform: 'uppercase', color: 'var(--text-muted)',
        }}>
          <i className={`fas ${active.icon}`} style={{ marginRight: 8 }} />
          Accomplishment
        </span>
        <div style={{ flexBasis: '16rem', maxWidth: '20rem' }}>
          <select
            className="form-select"
            aria-label="Accomplishment view"
            value={active.key}
            onChange={e => changeView(e.target.value)}
          >
            {allowed.map(v => (
              <option key={v.key} value={v.key}>{v.label}</option>
            ))}
          </select>
        </div>
      </div>

      <ActiveView />
    </div>
  );
}
