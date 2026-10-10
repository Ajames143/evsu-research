import { useSearchParams } from 'react-router-dom';
import Outcomes from './Outcomes.jsx';
import Budget from './Budget.jsx';
import Ethics from './Ethics.jsx';
import { FEATURES } from '../config/features.js';

/**
 * Shell for Compliance views. Navigation between sub-sections comes from
 * the sidebar dropdown (via ?view=), so no in-page selector is rendered.
 * /outcomes, /budget and /ethics keep their own routes so existing links resolve.
 */
const VIEWS = [
  { key: 'outcomes', Component: Outcomes },
  { key: 'budget',   Component: Budget, hidden: !FEATURES.budget },
  { key: 'ethics',   Component: Ethics, hidden: !FEATURES.ethics },
].filter(v => !v.hidden);

export default function Compliance() {
  const [searchParams] = useSearchParams();

  const requested = searchParams.get('view');
  const active = VIEWS.find(v => v.key === requested) || VIEWS[0];
  const ActiveView = active.Component;

  return (
    <div className="animate-in">
      <ActiveView />
    </div>
  );
}
