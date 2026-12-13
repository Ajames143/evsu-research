import { Link, useNavigate } from 'react-router-dom';
import { Chart as ChartJS, BarElement, CategoryScale, LinearScale, Tooltip } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { useFetch } from '../hooks/useFetch.js';
import SummaryCard from '../components/ui/SummaryCard.jsx';
import ControlPanelIcon from '../components/ui/ControlPanelIcon.jsx';
import LoadError from '../components/ui/LoadError.jsx';
import { formatDate } from '../utils/helpers.js';
import { STAGE_LABELS } from '../utils/constants.js';

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip);

function Activity({ title, rows, href, detail, empty }) {
  return (
    <section className="card">
      <h2 className="card__title">{title}</h2>
      {rows.length ? <ul className="officer-dashboard__records">
        {rows.map(row => <li key={href(row)}>
          <Link to={href(row)}>{row.title}</Link>
          <span className="text-muted">{detail(row)}</span>
        </li>)}
      </ul> : <p className="text-muted">{empty}</p>}
    </section>
  );
}

function sumBy(rows, key) {
  const groups = new Map();
  for (const row of rows) {
    const name = row[key] || 'Unspecified';
    groups.set(name, (groups.get(name) || 0) + Number(row.count));
  }
  return [...groups].sort((a, b) => b[1] - a[1]);
}

function CountChart({ title, entries, label = name => name, href, color }) {
  const navigate = useNavigate();
  const labels = entries.map(([name]) => label(name));
  const options = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    plugins: { legend: { display: false } },
    scales: {
      x: { beginAtZero: true, ticks: { precision: 0, maxTicksLimit: 6 }, title: { display: true, text: 'Count' } },
      y: {
        grid: { display: false },
        ticks: { autoSkip: false, callback: index => labels[index].length > 16 ? labels[index].slice(0, 15) + '…' : labels[index] },
      },
    },
    onClick: href ? (_event, [bar]) => { if (bar) navigate(href(entries[bar.index][0])); } : undefined,
  };
  return <>
    <div className="officer-dashboard__chart" style={{ height: Math.max(168, entries.length * 36 + 48) }}>
      <Bar aria-label={title} role="img" options={options} data={{
        labels,
        datasets: [{
          data: entries.map(([, count]) => count),
          backgroundColor: color,
          borderRadius: 4,
          maxBarThickness: 24,
        }],
      }} />
    </div>
    <details className="officer-dashboard__chart-data">
      <summary>View counts</summary>
      <ul className="officer-dashboard__records">
        {entries.map(([name, count]) => (
          <li key={name}>
            <div className="officer-dashboard__metric-label">
              {href ? <Link to={href(name)}>{label(name)}</Link> : <span>{label(name)}</span>}
              <strong>{count}</strong>
            </div>
          </li>
        ))}
      </ul>
    </details>
  </>;
}

export default function OfficerDashboard() {
  const { data, error, loading, refetch } = useFetch('/monitoring/dashboard');
  const totals = data?.projects.totals;
  const cards = [
    ['Faculty Researchers', data?.facultyCount, 'fa-users', '/faculty'],
    ['Research Records', totals?.total, 'fa-folder-open', '/monitoring'],
    ['Ongoing Research', totals?.ongoing, 'fa-chart-line', '/monitoring?stage=ongoing'],
    ['Completed Research', totals?.completed, 'fa-flag-checkered', '/monitoring?stage=completed'],
    ['Verified Accomplishments', data?.verificationCounts.verified, 'fa-award', '/verification?status=verified'],
  ];
  const work = [
    ['Pending verification', data?.verificationCounts.for_verification, 'fa-clipboard-check', '/verification', 'info'],
    ['Awaiting officer evaluation', totals?.pending_evaluation, 'fa-list-check', '/monitoring?evaluation=pending', 'warning'],
    ['Overdue project deadlines', totals?.overdue, 'fa-clock', '/monitoring?deadline=overdue', 'danger'],
  ];
  return (
    <div className="officer-dashboard">
      <header className="content__header">
        <h1 className="content__title">M&amp;E Officer Dashboard</h1>
        <div className="content__actions">
          <Link className="btn btn--secondary" to="/monitoring">Open research records</Link>
          <button className="btn btn--ghost" disabled={loading} onClick={refetch}>Refresh</button>
        </div>
      </header>
      {error && <LoadError message={error} onRetry={refetch} />}
      <section className="card officer-dashboard__queue" aria-labelledby="officer-queue-title">
        <h2 className="card__title" id="officer-queue-title">Needs attention</h2>
        <div className="grid-auto grid-auto--sm" aria-busy={loading}>
          {work.map(([label, count, icon, to, tone]) => (
            <Link key={label} to={to} className="officer-dashboard__task">
              <span className={`officer-dashboard__task-icon officer-dashboard__task-icon--${tone}`} aria-hidden="true">
                <ControlPanelIcon className={icon} />
              </span>
              <span>{label}</span>
              <strong>{count ?? '—'}</strong>
            </Link>
          ))}
        </div>
      </section>
      <div className="summary-cards">
        {cards.map(([label, value, icon, to]) => <SummaryCard key={label} {...{ label, value, icon, to, loading }} />)}
      </div>
      {data && <>
        <div className="grid-auto grid-auto--md officer-dashboard__section">
          <Activity title="Pending verification requests" rows={data.pending}
            href={row => `/verification/${row.record_type}/${row.id}`}
            detail={row => [row.first_name, row.last_name].join(' ')}
            empty="No evidence is awaiting verification." />
          <Activity title="Deadlines in the next 30 days" rows={data.upcoming}
            href={row => `/monitoring/projects/${row.id}`} detail={row => formatDate(row.end_date)}
            empty="No open projects are due in the next 30 days." />
        </div>
        <div className="grid-auto grid-auto--md officer-dashboard__section">
          <section className="card">
            <h2 className="card__title">Research progress</h2>
            <p>Average reported progress <strong>{totals.avg_progress == null ? '—' : `${totals.avg_progress}%`}</strong></p>
            {totals.total > 0 ? <CountChart title="Research project counts by stage" color="#7C1A22"
              entries={sumBy(data.projects.by_stage, 'stage')}
              label={stage => STAGE_LABELS[stage] ?? stage} href={stage => `/monitoring?stage=${stage}`} />
              : <p className="text-muted">No research records yet.</p>}
            <Link to="/research-requirements/compliance">View institutional requirement compliance</Link>
          </section>
          {['campus', 'department'].map(dimension => <section className="card" key={dimension}>
            <h2 className="card__title">Verified accomplishments by {dimension}</h2>
            {data.accomplishments.length ? <CountChart title={`Verified accomplishment counts by ${dimension}`}
              entries={sumBy(data.accomplishments, dimension)} color={dimension === 'campus' ? '#1E3A8A' : '#D97706'} />
              : <p className="text-muted">No verified accomplishments yet.</p>}
          </section>)}
        </div>
        <div className="grid-auto grid-auto--md officer-dashboard__section">
          <Activity title="Recent submissions" rows={data.recent}
            href={row => `/monitoring/projects/${row.id}`} detail={row => formatDate(row.submitted_at)}
            empty="No submissions yet." />
          <Activity title="Recent officer evaluations" rows={data.activity}
            href={row => `/monitoring/projects/${row.proposal_id}#evaluation-${row.id}`}
            detail={row => formatDate(row.evaluated_at)} empty="No officer evaluations yet." />
        </div>
      </>}
    </div>
  );
}
