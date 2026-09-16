import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Chart as ChartJS,
  ArcElement, Tooltip, Legend,
  CategoryScale, LinearScale,
  BarElement,
  Title,
} from 'chart.js';
import { Doughnut, Bar } from 'react-chartjs-2';
import { useAuth } from '../contexts/AuthContext.jsx';
import NewSubmissionButton from '../components/proposals/NewSubmissionButton.jsx';
import { useDashboardStats } from '../hooks/useDashboardStats.js';
import { useDashboardAnalytics } from '../hooks/useDashboardAnalytics.js';
import AnalyticsSection from '../components/dashboard/AnalyticsSection.jsx';
import { STAGE_LABELS, STAGE_COLORS, ROLE_LABELS } from '../utils/constants.js';
import { timeAgo, getInitials, avatarColor } from '../utils/helpers.js';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { DashboardSkeleton } from '../components/ui/Skeleton.jsx';
import { researchRequirementsApi } from '../api/researchRequirementsApi';
import { clearanceApi } from '../api/clearanceApi';

ChartJS.register(
  ArcElement, Tooltip, Legend,
  CategoryScale, LinearScale,
  BarElement, Title
);

/* ── Stat Card ── */
function StatCard({ icon, iconBg, iconColor, label, value, trend, trendLabel, trendUp, to }) {
  const inner = (
    <div className="stat-card">
      <div className="stat-card__icon" style={{ background: iconBg }}>
        <i className={`fas ${icon}`} style={{ color: iconColor }} />
      </div>
      <div className="stat-card__info">
        <div className="stat-card__label">{label}</div>
        <div className="stat-card__value">{value ?? '—'}</div>
        {trend !== undefined ? (
          <div className={`stat-card__trend stat-card__trend--${trendUp ? 'up' : 'down'}`}>
            <i className={`fas fa-arrow-${trendUp ? 'up' : 'down'}`} />
            <span>{trend} {trendLabel}</span>
          </div>
        ) : (
          <div className="stat-card__trend" aria-hidden="true" />
        )}
      </div>
    </div>
  );
  return to ? <Link to={to} style={{ textDecoration: 'none' }}>{inner}</Link> : inner;
}

/**
 * Each tile links to the page that owns the records it counts, so clicking a
 * number lands on the rows that produced it.
 *
 * Completed Papers deliberately points at the proposal list and NOT at
 * /research/files/complete_paper: the metric counts proposals that reached
 * stage 'completed', while that route filters by submission_type, which is a
 * different set — a completed R&D Proposal would be missing from it.
 */
const METRIC_CONFIG = {
  proposal: {
    label: 'Research Proposals',
    icon: 'fa-file-alt',
    to: '/research',
  },
  publication: {
    label: 'Publications',
    icon: 'fa-book-open',
    to: '/publications',
  },
  'completed paper': {
    label: 'Completed Papers',
    icon: 'fa-file-circle-check',
    to: '/research',
  },
};

/**
 * Faculty-facing "how am I doing against my rank's requirement" card.
 *
 * Renders an interactive KPI progress tracker with mini progress bars per metric.
 * Only metrics the RMEO Head has actually set a threshold for (min > 0) are shown.
 * Renders nothing if all metrics are unset or viewer has no linked faculty record.
 */
function FacultyComplianceCard({ year }) {
  const [data, setData] = useState(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    researchRequirementsApi.complianceForMe({ year })
      .then(r => { if (!cancelled) setData(r.data); })
      .catch(() => { if (!cancelled) setData(null); })
      .finally(() => { if (!cancelled) setLoaded(true); });
    return () => { cancelled = true; };
  }, [year]);

  if (!loaded || !data || data.status === 'no_requirement') return null;

  if (data.status === 'exempt') {
    return (
      <div className="alert alert--info" style={{ marginBottom: 'var(--space-6)' }}>
        <strong>Exempt from the research requirement</strong> for {data.exemption?.starts_on} – {data.exemption?.ends_on}.
        {data.exemption?.reason && <> Reason: {data.exemption.reason}</>}
      </div>
    );
  }

  const rawMetrics = [
    { key: 'proposal', min: data.min_proposals, actual: data.actual_proposals, noun: 'proposal' },
    { key: 'publication', min: data.min_publications, actual: data.actual_publications, noun: 'publication' },
    { key: 'completed paper', min: data.min_completed_papers, actual: data.actual_completed, noun: 'completed paper' },
  ].filter(m => Number(m.min) > 0);

  if (rawMetrics.length === 0) return null;

  const metrics = rawMetrics.map(m => {
    const cfg = METRIC_CONFIG[m.key] || { label: m.noun, icon: 'fa-chart-line', to: '/research' };
    const min = Number(m.min);
    const actual = Number(m.actual);
    const percent = Math.min(100, Math.round((actual / min) * 100));
    const isMet = actual >= min;
    const remaining = Math.max(0, min - actual);
    return { ...m, ...cfg, min, actual, percent, isMet, remaining };
  });

  const allMet = data.status === 'compliant' || data.status === 'exceeded';
  const statusLabel = {
    exceeded: 'Exceeded', compliant: 'Compliant', at_risk: 'At Risk',
    partially_compliant: 'Partially Compliant', non_compliant: 'Non-Compliant',
  }[data.status] || 'In Progress';
  const statusColor = allMet ? 'success' : (data.status === 'non_compliant' ? 'danger' : 'warning');

  return (
    <div
      className="card animate-in"
      style={{
        padding: 'var(--space-5) var(--space-6)',
        marginBottom: 'var(--space-6)',
      }}
    >
      {/* Header with Title and Overall Status Badge */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, marginBottom: 'var(--space-4)' }}>
        <div>
          <h3 className="card__title" style={{ margin: 0, fontSize: '1rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            Research Output Commitment — {data.academic_rank}
            <span style={{ fontSize: '0.8rem', fontWeight: 400, color: 'var(--text-muted)' }}>({data.year})</span>
          </h3>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', marginTop: 2 }}>
            University rank-based output quota tracked against approved research outputs.
          </div>
        </div>

        {/* Status Pill Badge */}
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '4px 12px',
            borderRadius: 9999,
            background: `var(--color-${statusColor}-light)`,
            color: `var(--color-${statusColor})`,
            fontWeight: 600,
            fontSize: 'var(--text-xs)',
          }}
        >
          <i className={`fas ${allMet ? 'fa-check' : 'fa-hourglass-half'}`} />
          {statusLabel}{data.compliance_percent !== null && data.compliance_percent !== undefined && ` · ${data.compliance_percent}%`}
        </span>
      </div>

      {/* Progress Cards Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: 'var(--space-4)',
        }}
      >
        {metrics.map(m => (
          <Link
            key={m.key}
            to={m.to}
            className="card--hover"
            title={`View ${m.label}`}
            style={{
              background: 'var(--bg-secondary, #F9FAFB)',
              border: '1px solid var(--border-color, #E5E7EB)',
              borderRadius: 'var(--radius-md, 8px)',
              padding: 'var(--space-4)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
              textDecoration: 'none',
              color: 'inherit',
            }}
          >
            {/* Top Label & Status */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span
                style={{
                  fontSize: 'var(--text-xs)',
                  fontWeight: 600,
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <i className={`fas ${m.icon}`} style={{ color: m.isMet ? 'var(--color-success)' : 'var(--color-primary)' }} />
                {m.label}
              </span>
              {m.isMet ? (
                <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-success)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <i className="fas fa-check" /> Met
                </span>
              ) : (
                <span style={{ fontSize: 'var(--text-xs)', fontWeight: 600, color: 'var(--color-warning)' }}>
                  {m.remaining} more needed
                </span>
              )}
            </div>

            {/* Numbers */}
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
              <span style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--text-primary)' }}>{m.actual}</span>
              <span style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>/ {m.min} required</span>
              <span
                style={{
                  marginLeft: 'auto',
                  fontSize: 'var(--text-xs)',
                  fontWeight: 700,
                  color: m.isMet ? 'var(--color-success)' : 'var(--text-muted)',
                }}
              >
                {m.percent}%
              </span>
            </div>

            {/* Visual Progress Bar */}
            <div
              style={{
                width: '100%',
                height: 6,
                background: 'rgba(0,0,0,0.06)',
                borderRadius: 3,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${m.percent}%`,
                  height: '100%',
                  background: m.isMet ? 'var(--color-success)' : 'var(--color-primary)',
                  borderRadius: 3,
                  transition: 'width 0.4s ease-in-out',
                }}
              />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

/**
 * Faculty-facing "am I cleared this period?" card.
 *
 * Clearance reads output already recorded by the period's cutoff — nothing is
 * submitted here, so this card is a statement of standing, not a form. A
 * member with no clearance period open sees nothing at all rather than an
 * empty shell.
 *
 * The verdict shown is the effective one: the RMEO's override where there is
 * one, otherwise what the rank thresholds computed.
 */
function FacultyClearanceCard() {
  const [data, setData] = useState(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    clearanceApi.forMe()
      .then(r => { if (!cancelled) setData(r.data); })
      .catch(() => { if (!cancelled) setData(null); })
      .finally(() => { if (!cancelled) setLoaded(true); });
    return () => { cancelled = true; };
  }, []);

  if (!loaded || !data?.period || !data?.clearance) return null;

  const { period, clearance } = data;
  const cleared = clearance.effective_status === 'cleared';
  const cutoff = new Date(period.cutoff_on).toLocaleDateString('en-US', {
    month: 'long', day: 'numeric', year: 'numeric',
  });

  // One status strip, not a second scorecard: the Research Output Commitment
  // card directly above already shows the counts against the same thresholds,
  // so repeating them here only invited the two to be read as disagreeing.
  return (
    <div className="card animate-in" style={{
      padding: 'var(--space-4) var(--space-6)', marginBottom: 'var(--space-6)',
      display: 'flex', alignItems: 'center', justifyContent: 'space-between',
      flexWrap: 'wrap', gap: 12,
    }}>
      <div>
        <span style={{ fontWeight: 700, fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>
          Research Clearance — {period.name}
        </span>
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', marginTop: 2 }}>
          {cleared
            ? `Cleared on ${period.cycle_year} output recorded by ${cutoff}.`
            : `Record the outstanding ${period.cycle_year} output on or before ${cutoff} to be cleared.`}
        </div>
        {clearance.override_status && (
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-warning)', fontWeight: 600, marginTop: 2 }}>
            <i className="fas fa-user-pen" style={{ marginRight: 5 }} />
            Set by the Research Office
            {clearance.override_reason ? ` — ${clearance.override_reason}` : ''}
          </div>
        )}
      </div>
      <StatusBadge status={clearance.effective_status} />
    </div>
  );
}

/* ── Dashboard ── */
export default function Dashboard() {
  const { user } = useAuth();
  const {
    loading, error,
    stats, stage_chart, recent_proposals, displayYear,
    proposalTrend, thisMonthData, prevMonthData,
    barData, barOptions, doughnutData, doughnutOptions,
    yearMode, setYearMode,
    exporting, handleExport,
  } = useDashboardStats();

  // Oversight roles get an institution-wide analytics section below the
  // personal overview; the hook skips the request entirely for everyone else.
  const analytics = useDashboardAnalytics(user, displayYear);

  useEffect(() => { document.title = 'Dashboard | EVSU RMEIMS'; }, []);

  if (loading) return <DashboardSkeleton />;
  if (error) return <div className="alert alert--danger" style={{ margin: 'var(--space-8)' }}>{error}</div>;

  const userName = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'System';

  return (
    <div style={{ padding: 'var(--space-8)' }}>

      {/* A coordinator sees nothing until the ORME Head assigns an area (migration 085). */}
      {user?.role === 'coordinator' && !user?.scope_campus && !user?.scope_college && (
        <div className="alert alert--warning" style={{ marginBottom: 'var(--space-5)' }}>
          <strong>No campus or college assigned.</strong> Your account shows no research until the ORME Head
          assigns your area in User Management.
        </div>
      )}

      {/* Page Header */}
      <div className="content__header">
        <div>
          <div className="evsu-dashboard-badge">
            <i className="fas fa-landmark" />
            <span>AY {displayYear || new Date().getFullYear()} • Research Monitoring &amp; Evaluation</span>
          </div>
          <h1 className="content__title">Faculty Research Dashboard</h1>
          <p className="content__subtitle">
            Welcome, <strong>{userName}</strong> • {ROLE_LABELS[user?.role] || user?.role} — Eastern Visayas State University
          </p>
        </div>
        <div className="content__actions">
          <button className="btn btn--ghost" onClick={handleExport} disabled={exporting}>
            {exporting
              ? <><i className="fas fa-spinner fa-spin" /> Exporting…</>
              : <><i className="fas fa-file-excel" /> Export Excel</>}
          </button>
          <NewSubmissionButton label="New Proposal" />
        </div>
      </div>

      {/* Faculty Research Requirement & Quota Tracker (Hero position) */}
      {user?.role === 'faculty' && (
        <FacultyComplianceCard year={displayYear || new Date().getFullYear()} />
      )}

      {/* Clearance for the open period, judged against the same thresholds. */}
      {user?.role === 'faculty' && <FacultyClearanceCard />}

      {/* Stat Cards */}
      <div className="stat-cards animate-in">
        <StatCard
          icon="fa-users"
          iconBg="rgba(124, 26, 34, 0.10)" iconColor="#7C1A22"
          label="Faculty's" value={stats.total_faculty}
        />
        <StatCard
          icon="fa-file-lines"
          iconBg="rgba(217, 119, 6, 0.10)" iconColor="#D97706"
          label="Research Proposals" value={stats.total_proposals}
          trend={proposalTrend.value} trendLabel="new vs last month" trendUp={proposalTrend.up}
          to="/research"
        />
        <StatCard
          icon="fa-clock-rotate-left"
          iconBg="rgba(37, 99, 235, 0.10)" iconColor="#2563EB"
          label="Ongoing Studies" value={stats.ongoing}
          to="/reviews"
        />

        <StatCard
          icon="fa-circle-check"
          iconBg="rgba(5, 150, 105, 0.10)" iconColor="#059669"
          label="Completed Papers" value={stats.completed}
          trend={String(thisMonthData.completed)} trendLabel="this month"
          trendUp={thisMonthData.completed >= prevMonthData.completed}
        />
      </div>

      {/* Charts Row */}
      <div className="split" style={{ marginBottom: 'var(--space-5)' }}>

        {/* Bar Chart */}
        <div className="card" style={{ padding: 'var(--space-6)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-4)' }}>
            <h3 className="card__title">
              Proposals Over Time{' '}
              <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: '0.8rem' }}>({displayYear})</span>
            </h3>
            <div style={{ display: 'flex', gap: 8 }}>
              {['this', 'last'].map((mode) => (
                <button
                  key={mode}
                  className={`btn btn--sm ${yearMode === mode ? 'btn--outline' : 'btn--ghost'}`}
                  style={{ padding: '4px 14px', fontSize: '0.75rem' }}
                  onClick={() => setYearMode(mode)}
                >
                  {mode === 'this' ? 'This Year' : 'Last Year'}
                </button>
              ))}
            </div>
          </div>

          {/* Legend */}
          <div style={{ display: 'flex', gap: 16, marginBottom: 'var(--space-3)' }}>
            {[['#8B1218', 'Submitted'], ['#10B981', 'Completed']].map(([color, label]) => (
              <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                <span style={{ width: 10, height: 10, borderRadius: '50%', background: color, display: 'inline-block' }} />
                {label}
              </div>
            ))}
          </div>

          <div style={{ height: 'clamp(180px, 30vw, 260px)' }}>
            <Bar data={barData} options={barOptions} />
          </div>
        </div>

        {/* Doughnut Chart */}
        <div className="card" style={{ padding: 'var(--space-6)' }}>
          <h3 className="card__title" style={{ marginBottom: 'var(--space-5)' }}>Stage Distribution</h3>
          <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {stage_chart.length > 0
              ? <Doughnut data={doughnutData} options={doughnutOptions} />
              : <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>No data yet</p>}
          </div>

          {/* Stage legend — only stages the ring actually has a slice for,
              so a legend dot always has a matching band to point at */}
          <div className="grid-auto" style={{ '--grid-min': '7rem', gap: '4px 8px', marginTop: 'var(--space-4)' }}>
            {stage_chart.filter((s) => s.count > 0).map(({ stage: key }) => (
              <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: STAGE_COLORS[key], flexShrink: 0 }} />
                {STAGE_LABELS[key] || key}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Proposals Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'var(--space-5) var(--space-6)' }}>
          <h3 className="card__title">Recent Proposals</h3>
          <Link to="/research" className="btn btn--ghost btn--sm">
            View All <i className="fas fa-arrow-right" style={{ fontSize: '0.75rem' }} />
          </Link>
        </div>

        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th style={{ paddingLeft: 'var(--space-6)' }}>Proposal</th>
                <th>Instructor</th>
                <th>Department</th>
                <th>Status</th>
                <th>Submitted</th>
                <th style={{ textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {recent_proposals.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: 'var(--space-10)', color: 'var(--text-muted)' }}>
                    <i className="fas fa-inbox" style={{ fontSize: '2rem', display: 'block', marginBottom: 8, opacity: 0.3 }} />
                    No proposals yet
                  </td>
                </tr>
              ) : recent_proposals.map((p) => {
                const initials = getInitials(p.first_name, p.last_name);
                const bgColor = avatarColor(p.first_name + p.last_name);
                const name = [p.first_name, p.last_name].filter(Boolean).join(' ');
                const titleText = p.title?.length > 55 ? p.title.substring(0, 55) + '…' : p.title;
                const dateVal = p.submitted_at || p.created_at;

                return (
                  <tr key={p.id} className="animate-in">
                    <td style={{ paddingLeft: 'var(--space-6)', maxWidth: 280 }}>
                      <Link to={`/research/${p.id}`} style={{ color: 'var(--text-primary)', fontWeight: 500, fontSize: 'var(--text-sm)' }}>
                        {titleText}
                      </Link>
                    </td>
                    <td>
                      <div className="table__user">
                        {p.photo ? (
                          <img src={`/uploads/photos/${p.photo}`} alt={name} className="table__user-avatar" />
                        ) : (
                          <div
                            className="table__user-avatar table__user-avatar--placeholder"
                            style={{ background: bgColor, color: '#fff', fontWeight: 700, fontSize: '0.6875rem' }}
                          >
                            {initials}
                          </div>
                        )}
                        <span className="table__user-name">{name}</span>
                      </div>
                    </td>
                    <td style={{ color: 'var(--text-secondary)' }}>{p.department}</td>
                    <td><StatusBadge kind="stage" status={p.stage} submissionType={p.submission_type} /></td>
                    <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)', whiteSpace: 'nowrap' }}>
                      {timeAgo(dateVal)}
                    </td>
                    <td>
                      <div className="table__actions" style={{ justifyContent: 'center' }}>
                        <Link to={`/research/${p.id}`} className="btn btn--ghost btn--icon btn--sm" title="View">
                          <i className="fas fa-eye" />
                        </Link>
                        <Link to={`/research/${p.id}`} className="btn btn--ghost btn--icon btn--sm" title="View Details">
                          <i className="fas fa-arrow-up-right-from-square" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {analytics.allowed && <AnalyticsSection analytics={analytics} />}

    </div>
  );
}
