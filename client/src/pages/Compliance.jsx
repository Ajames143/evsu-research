import { useSearchParams } from 'react-router-dom';
import Outcomes from './Outcomes.jsx';
import Budget from './Budget.jsx';
import Ethics from './Ethics.jsx';
import { FEATURES } from '../config/features.js';

/**
 * Single shell for what used to be the Compliance sidebar dropdown, mirroring
 * pages/Plans.jsx and proposals/ResearchHub.jsx: one select instead of three
 * nav items, each option rendering the same page component its own route did.
 * /outcomes, /budget and /ethics stay routed, so existing links still resolve.
 *
 * The choice lives in `?view=` so it survives a reload and the back button.
 */
const VIEWS = [
  { key: 'outcomes', label: 'Outcomes', icon: 'fa-bullseye',       Component: Outcomes },
  { key: 'budget',   label: 'Budget',   icon: 'fa-wallet',         Component: Budget, hidden: !FEATURES.budget },
  { key: 'ethics',   label: 'Ethics',   icon: 'fa-balance-scale',  Component: Ethics, hidden: !FEATURES.ethics },
].filter(v => !v.hidden);

export default function Compliance() {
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
          Compliance
        </span>
        <div style={{ flexBasis: '16rem', maxWidth: '20rem' }}>
          <select
            className="form-select"
            aria-label="Compliance view"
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
