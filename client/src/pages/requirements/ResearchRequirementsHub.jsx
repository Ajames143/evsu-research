import { useSearchParams } from 'react-router-dom';
import ResearchRequirements from './ResearchRequirements.jsx';
import ComplianceDashboard from './ComplianceDashboard.jsx';
import Clearance from './Clearance.jsx';

/**
 * Single shell for the three rank-threshold screens, mirroring
 * pages/Compliance.jsx, pages/Plans.jsx and proposals/ResearchHub.jsx: one
 * select instead of three sidebar items, each option rendering the same page
 * component its own route did.
 *
 * The three belong together because they are one instrument read three ways.
 * Thresholds is where the RMEO Head sets what each rank owes; Compliance is
 * the live report of who is tracking against it; Clearance is the decision
 * taken against it at a deadline, and the only one of the three that keeps a
 * record. Splitting them across three links made the last two look like
 * duplicates of each other.
 *
 * /research-requirements/compliance and /research-requirements/clearance stay
 * routed, so existing links and bookmarks still resolve.
 *
 * The choice lives in `?view=` so it survives a reload and the back button.
 */
const VIEWS = [
  { key: 'thresholds', label: 'Thresholds', icon: 'fa-clipboard-check', Component: ResearchRequirements },
  { key: 'compliance', label: 'Compliance', icon: 'fa-chart-pie',       Component: ComplianceDashboard },
  { key: 'clearance',  label: 'Clearance',  icon: 'fa-stamp',           Component: Clearance },
];

export default function ResearchRequirementsHub() {
  const [searchParams, setSearchParams] = useSearchParams();

  const requested = searchParams.get('view');
  const active = VIEWS.find(v => v.key === requested) || VIEWS[0];
  const ActiveView = active.Component;

  return (
    <div className="animate-in">
      <div className="cluster" style={{ gap: 12, padding: '24px 32px 0', alignItems: 'center' }}>
        <span style={{
          fontSize: 'var(--text-xs)', fontWeight: 700, letterSpacing: '0.06em',
          textTransform: 'uppercase', color: 'var(--text-muted)',
        }}>
          <i className={`fas ${active.icon}`} style={{ marginRight: 8 }} />
          Research Requirements
        </span>
        <div style={{ flexBasis: '16rem', maxWidth: '20rem' }}>
          <select
            className="form-select"
            aria-label="Research requirements view"
            value={active.key}
            onChange={e => setSearchParams({ view: e.target.value }, { replace: true })}
          >
            {VIEWS.map(v => (
              <option key={v.key} value={v.key}>{v.label}</option>
            ))}
          </select>
        </div>
      </div>

      <ActiveView />
    </div>
  );
}
