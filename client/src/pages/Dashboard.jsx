import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Chart as ChartJS,
  ArcElement, Tooltip, Legend,
  CategoryScale, LinearScale,
  PointElement, LineElement,
  Filler, Title,
} from 'chart.js';
import { Doughnut, Line } from 'react-chartjs-2';
import { useAuth } from '../contexts/AuthContext.jsx';
import NewSubmissionButton from '../components/proposals/NewSubmissionButton.jsx';
import { useDashboardStats } from '../hooks/useDashboardStats.js';
import { useDashboardAnalytics } from '../hooks/useDashboardAnalytics.js';
import AnalyticsSection from '../components/dashboard/AnalyticsSection.jsx';
import { STAGE_LABELS, STAGE_COLORS, ROLE_LABELS } from '../utils/constants.js';
import { timeAgo, getInitials, avatarColor } from '../utils/helpers.js';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { DashboardSkeleton } from '../components/ui/Skeleton.jsx';

ChartJS.register(
  ArcElement, Tooltip, Legend,
  CategoryScale, LinearScale,
  PointElement, LineElement,
  Filler, Title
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

/* ── Dashboard ── */
export default function Dashboard() {
  const { user } = useAuth();
  const {
    loading, error,
    stats, stage_chart, recent_proposals, displayYear,
    proposalTrend, thisMonthData, prevMonthData,
    lineData, lineOptions, doughnutData, doughnutOptions,
    yearMode, setYearMode,
    exporting, handleExport,
  } = useDashboardStats();

  // Oversight roles get an institution-wide analytics section below the
  // personal overview; the hook skips the request entirely for everyone else.
  const analytics = useDashboardAnalytics(user, displayYear);

  useEffect(() => { document.title = 'Dashboard | EVSU RMEIMS'; }, []);

  if (loading) return <DashboardSkeleton />;
  if (error) return <div className="alert alert--danger" style={{ margin: 'var(--space-8)' }}>{error}</div>;

  const userName  = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'System';

  return (
    <div style={{ padding: 'var(--space-8)' }}>

      {/* Page Header */}
      <div className="content__header">
        <div>
          <h1 className="content__title">Dashboard</h1>
          <p className="content__subtitle">
            Welcome back, <strong>{userName}</strong>! Here's an overview of the research system.
          </p>
        </div>
        <div className="content__actions">
          <button className="btn btn--ghost" onClick={handleExport} disabled={exporting}>
            {exporting
              ? <><i className="fas fa-spinner fa-spin" /> Exporting…</>
              : <><i className="fas fa-download" /> Export CSV</>}
          </button>
          <NewSubmissionButton label="New Proposal" />
        </div>
      </div>

      {/* Stat Cards */}
      <div className="stat-cards animate-in">
        <StatCard
          icon="fa-chalkboard-teacher"
          iconBg="rgba(139,18,24,0.12)" iconColor="var(--color-primary)"
          label="Total Faculty" value={stats.total_faculty}
        />
        <StatCard
          icon="fa-file-alt"
          iconBg="rgba(249,115,22,0.12)" iconColor="#F97316"
          label="Total Proposals" value={stats.total_proposals}
          trend={proposalTrend.value} trendLabel="new vs last month" trendUp={proposalTrend.up}
          to="/research"
        />
        <StatCard
          icon="fa-clock"
          iconBg="rgba(245,158,11,0.12)" iconColor="#F59E0B"
          label="Ongoing" value={stats.ongoing}
          to="/reviews"
        />

        <StatCard
          icon="fa-check-circle"
          iconBg="rgba(16,185,129,0.12)" iconColor="var(--color-success)"
          label="Total Completed" value={stats.completed}
          trend={String(thisMonthData.completed)} trendLabel="this month"
          trendUp={thisMonthData.completed >= prevMonthData.completed}
        />
      </div>

      {/* Charts Row */}
      <div className="split" style={{ marginBottom: 'var(--space-5)' }}>

        {/* Line Chart */}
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
            <Line data={lineData} options={lineOptions} />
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
                const initials  = getInitials(p.first_name, p.last_name);
                const bgColor   = avatarColor(p.first_name + p.last_name);
                const name      = [p.first_name, p.last_name].filter(Boolean).join(' ');
                const titleText = p.title?.length > 55 ? p.title.substring(0, 55) + '…' : p.title;
                const dateVal   = p.submitted_at || p.created_at;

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
                    <td><StatusBadge status={p.stage} /></td>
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
