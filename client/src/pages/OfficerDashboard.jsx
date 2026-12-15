import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Chart as ChartJS, BarElement, CategoryScale, LinearScale, Tooltip } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { useFetch } from '../hooks/useFetch.js';
import SummaryCard from '../components/ui/SummaryCard.jsx';
import ControlPanelIcon from '../components/ui/ControlPanelIcon.jsx';
import LoadError from '../components/ui/LoadError.jsx';
import { formatDate } from '../utils/helpers.js';
import { STAGE_LABELS } from '../utils/constants.js';
import { FINDINGS, FOLLOW_UP } from '../components/proposals/EvaluationHistory.jsx';

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip);

/** Canvas cannot read CSS variables, so resolve the design token when the chart renders. */
function cssVar(name, fallback) {
  if (typeof window === 'undefined') return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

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

function CountChart({ title, entries, label = name => name, href, colorToken }) {
  const navigate = useNavigate();
  const muted = cssVar('--text-muted', '#64748B');
  const gridColor = cssVar('--border-color', '#E2E8F0');
  const labels = entries.map(([name]) => label(name));
  const options = {
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    animation: false,
    plugins: { legend: { display: false } },
    scales: {
      x: {
        beginAtZero: true,
        grid: { color: gridColor },
        ticks: { precision: 0, maxTicksLimit: 6, color: muted },
        title: { display: true, text: 'Count', color: muted },
      },
      y: {
        grid: { display: false },
        ticks: { autoSkip: false, color: muted, callback: index => labels[index].length > 16 ? labels[index].slice(0, 15) + '…' : labels[index] },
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
          backgroundColor: cssVar(colorToken, '#7C1A22'),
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
  // Submissions and researchers' follow-up responses arrive as notifications; refresh the counts with them.
  useEffect(() => {
    window.addEventListener('rmeims:notification', refetch);
    return () => window.removeEventListener('rmeims:notification', refetch);
  }, [refetch]);
  const totals = data?.projects.totals;
  const cards = [
    ['Faculty Researchers', data?.facultyCount, 'fa-users', '/faculty'],
    ['Research Records', totals?.total, 'fa-folder-open', '/monitoring'],
    ['Ongoing Research', totals?.ongoing, 'fa-chart-line', '/monitoring?stage=ongoing'],
    ['Completed Research', totals?.completed, 'fa-flag-checkered', '/monitoring?stage=completed'],
    ['Verified Accomplishments', data?.verificationCounts.verified, 'fa-award', '/verification?status=verified'],
  ];
  const work = [
    ['Responses to review', data?.followUpCounts.responded, 'fa-reply', '/monitoring?follow_up=responded', 'info'],
    ['Overdue follow-ups', data?.followUpCounts.overdue, 'fa-flag', '/monitoring?follow_up=overdue', 'danger'],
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
          <Activity title="Follow-ups needing action" rows={data.followUps}
            href={row => `/monitoring/projects/${row.id}?tab=evaluations`}
            detail={row => [FOLLOW_UP[row.follow_up_state]?.label, row.follow_up_due && `due ${formatDate(row.follow_up_due)}`].filter(Boolean).join(' · ')}
            empty="No open follow-ups." />
          <section className="card">
            <h2 className="card__title">Latest evaluation findings</h2>
            <p className="text-muted">Each project counted once, by its most recent evaluation.</p>
            <ul className="officer-dashboard__records">
              {Object.entries(FINDINGS).map(([key, label]) => (
                <li key={key}>
                  <div className="officer-dashboard__metric-label">
                    <Link to={`/monitoring?finding=${key}`}>{label}</Link>
                    <strong>{data.followUpCounts[key] ?? 0}</strong>
                  </div>
                </li>
              ))}
            </ul>
          </section>
          <Activity title="Deadlines in the next 30 days" rows={data.upcoming}
            href={row => `/monitoring/projects/${row.id}`} detail={row => formatDate(row.end_date)}
            empty="No open projects are due in the next 30 days." />
        </div>
        <div className="grid-auto grid-auto--md officer-dashboard__section">
          <section className="card">
            <h2 className="card__title">Research progress</h2>
            <p>Average reported progress <strong>{totals.avg_progress == null ? '—' : `${totals.avg_progress}%`}</strong></p>
            {totals.total > 0 ? <CountChart title="Research project counts by stage" colorToken="--color-primary"
              entries={sumBy(data.projects.by_stage, 'stage')}
              label={stage => STAGE_LABELS[stage] ?? stage} href={stage => `/monitoring?stage=${stage}`} />
              : <p className="text-muted">No research records yet.</p>}
            <Link to="/research-requirements/compliance">View institutional requirement compliance</Link>
          </section>
          {['campus', 'department'].map(dimension => <section className="card" key={dimension}>
            <h2 className="card__title">Verified accomplishments by {dimension}</h2>
            {data.accomplishments.length ? <CountChart title={`Verified accomplishment counts by ${dimension}`}
              entries={sumBy(data.accomplishments, dimension)} colorToken={dimension === 'campus' ? '--color-secondary' : '--color-accent'} />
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
