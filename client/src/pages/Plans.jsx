import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';
import Policies from './Policies.jsx';
import TechTransfer from './TechTransfer.jsx';
import FundingOpportunities from './proposals/FundingOpportunities.jsx';
import PublicationList from './publications/PublicationList.jsx';
import Commercialization from './publications/Commercialization.jsx';
import Presentations from './publications/Presentations.jsx';

/**
 * Shell for Future Plans views. Navigation between sub-sections comes from
 * the sidebar dropdown (via ?view=), so no in-page selector is rendered.
 * Standalone routes (/policies, /publications, …) keep working unchanged.
 */
const VIEWS = [
  { key: 'policies',          Component: Policies },
  { key: 'tech-transfer',     Component: TechTransfer },
  { key: 'funding',           Component: FundingOpportunities, roles: ['admin', 'coordinator', 'director', 'executive'] },
  { key: 'publication',       Component: PublicationList },
  { key: 'commercialization', Component: Commercialization },
  { key: 'presentation',      Component: Presentations },
];

export default function Plans() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();

  const allowed  = VIEWS.filter(v => !v.roles || v.roles.includes(user?.role));
  const requested = searchParams.get('view');
  const active   = allowed.find(v => v.key === requested) || allowed[0];
  const ActiveView = active.Component;

  return (
    <div className="animate-in">
      <ActiveView />
    </div>
  );
}
