import { useSearchParams } from 'react-router-dom';
import ResearchRequirements from './ResearchRequirements.jsx';
import ComplianceDashboard from './ComplianceDashboard.jsx';
import Clearance from './Clearance.jsx';

const VIEWS = [
  { key: 'thresholds', Component: ResearchRequirements },
  { key: 'compliance', Component: ComplianceDashboard },
  { key: 'clearance',  Component: Clearance },
];

export default function ResearchRequirementsHub() {
  const [searchParams] = useSearchParams();
  const requested  = searchParams.get('view');
  const active     = VIEWS.find(v => v.key === requested) || VIEWS[0];
  const ActiveView = active.Component;

  return (
    <div className="animate-in">
      <ActiveView />
    </div>
  );
}
