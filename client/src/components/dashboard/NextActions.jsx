import ControlPanelIcon from '../ui/ControlPanelIcon.jsx';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { useFetch } from '../../hooks/useFetch.js';
import { useOpenCalls } from '../../hooks/useOpenCalls.js';
import { formatDate } from '../../utils/helpers.js';
import LoadError from '../ui/LoadError.jsx';

export default function NextActions() {
  const { user } = useAuth();
  const faculty = user?.role === 'faculty';
  const verifier = ['admin', 'staff'].includes(user?.role);
  const update = useFetch(faculty ? '/update-cycles/mine' : null);
  const calls = useOpenCalls();
  const due = update.data?.cycle && !update.data?.submission;
  const actions = faculty ? [
    ...(due ? [{ to: '/my-update', label: 'Complete research update', body: 'Due ' + formatDate(update.data.cycle.due_on) }] : []),
    { to: '/research?status=draft', label: 'Continue a draft', body: 'Open your saved research and finish the details.' },
    { to: '/research/hub?view=add', label: 'Add research', body: 'Save a draft now. You can add details later.' },
    ...(calls.hasOpenCall ? [{ to: '/research/create', label: 'Submit for review', body: 'A call is open. Choose a call and prepare your submission.' }] : []),
    { to: '/research-output', label: 'Check my requirements', body: 'See your recorded outputs and remaining requirements.' },
  ] : verifier ? [
    ...(user?.role === 'admin' ? [{ to: '/faculty', label: 'Manage faculty', body: 'Open faculty profiles and research portfolios.' }] : []),
    { to: '/needs-attention', label: 'Follow up research', body: 'Check records flagged for attention.' },
    { to: '/verification', label: 'Verify reported outputs', body: 'Review evidence submitted by faculty.' },
    { to: '/update-cycles', label: 'Manage research updates', body: 'Check update cycles and submissions.' },
  ] : [
    ...(['coordinator'].includes(user?.role) ? [{ to: '/reviews', label: 'Review submissions', body: 'Open submissions and record review results.' }] : []),
    { to: '/research', label: 'Browse research', body: 'Find research records and check progress.' },
    { to: '/reports', label: 'View reports', body: 'Review research activity and results.' },
  ];
  return <section className="dashboard-actions" aria-labelledby="next-actions-title">
    <h2 id="next-actions-title" className="dashboard-actions__heading">What to do next</h2>
    {faculty && update.loading && <p role="status">Checking your research update deadline...</p>}
    {faculty && update.error && <LoadError compact message={update.error} onRetry={update.refetch} />}
    {faculty && calls.error && <LoadError compact message="Could not check open calls. Your draft can still be saved." onRetry={calls.refetch} />}
    {faculty && !calls.loading && !calls.error && !calls.hasOpenCall && <p>No call is open. You can still save a draft and submit when a call opens.</p>}
    <div className="dashboard-tiles dashboard-tiles--actions">
      {actions.map(action => <Link key={action.to} className="dashboard-tile dashboard-tile--action" to={action.to}>
        <span className="dashboard-tile__label">{action.label}</span>
        <ControlPanelIcon className={'fas ' + ({ '/faculty': 'fa-users', '/needs-attention': 'fa-flag', '/verification': 'fa-clipboard-check', '/update-cycles': 'fa-calendar-check', '/my-update': 'fa-pen-to-square', '/research?status=draft': 'fa-file-pen', '/research/hub?view=add': 'fa-file-circle-plus', '/research/create': 'fa-paper-plane', '/research-output': 'fa-list-check', '/reviews': 'fa-clipboard-list', '/research': 'fa-folder-open', '/reports': 'fa-chart-column' }[action.to] || 'fa-arrow-right') + ' dashboard-tile__icon'} aria-hidden="true" />
        <span className="dashboard-tile__description">{action.body}</span>
      </Link>)}
    </div>
  </section>;
}
