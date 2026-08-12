import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Chart as ChartJS,
  ArcElement, Tooltip, Legend,
  CategoryScale, LinearScale,
  PointElement, LineElement,
  Filler, Title,
} from 'chart.js';
import { Doughnut, Line } from 'react-chartjs-2';
import { useFetch } from '../hooks/useFetch.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import api from '../api/axios.js';
import { STATUS_COLORS, STATUS_LABELS, ROLE_LABELS } from '../utils/constants.js';
import { timeAgo, getInitials, avatarColor, truncate, formatDate } from '../utils/helpers.js';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import { DashboardSkeleton } from '../components/ui/Skeleton.jsx';
import { useToast } from '../components/ui/Toast.jsx';

ChartJS.register(
  ArcElement, Tooltip, Legend,
  CategoryScale, LinearScale,
  PointElement, LineElement,
  Filler, Title
);

/* ── helpers ── */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* ── Stat Card ── */
function StatCard({ icon, iconBg, iconColor, borderColor, label, value, trend, trendLabel, trendUp, to }) {
  const inner = (
    <div className="stat-card" style={{ borderTop: `3px solid ${borderColor}` }}>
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
          <div className="stat-card__trend" aria-hidden="true" /> /* spacer keeps equal height */
        )}
      </div>
    </div>
  );
  return to ? <Link to={to} style={{ textDecoration: 'none' }}>{inner}</Link> : inner;
}

/* ── Main Dashboard ── */
export default function Dashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [yearMode, setYearMode] = useState('this'); // 'this' | 'last'
  const [exporting, setExporting] = useState(false);

  const thisYear = new Date().getFullYear();
  const fetchYear = yearMode === 'last' ? thisYear - 1 : thisYear;
  const { data, loading, error } = useFetch(`/dashboard/stats?year=${fetchYear}`);

  useEffect(() => { document.title = 'Dashboard | EVSU RMEIMS'; }, []);

  if (loading) return <DashboardSkeleton />;
  if (error) return <div className="alert alert--danger" style={{ margin: 'var(--space-8)' }}>{error}</div>;

  const { stats = {}, status_chart = [], recent_proposals = [], monthly_trend = [], year: displayYear = new Date().getFullYear() } = data || {};

  /* ── Dynamic trends (computed from monthly_trend data) ── */
  const currentMonth = new Date().getMonth();
  const thisMonthData = monthly_trend[currentMonth] || { submitted: 0, completed: 0 };
  const prevMonthData = monthly_trend[currentMonth - 1] || { submitted: 0, completed: 0 };

  function computeTrend(current, previous) {
    if (previous === 0) return current > 0 ? { value: '+' + current, up: true } : { value: '0', up: true };
    const pct = Math.round(((current - previous) / previous) * 100);
    return { value: Math.abs(pct) + '%', up: pct >= 0 };
  }

  const proposalTrend = computeTrend(thisMonthData.submitted, prevMonthData.submitted);

  /* ── Line chart data ── */
  const lineLabels = MONTHS;
  const submitted = monthly_trend.map(m => m.submitted);
  const completed = monthly_trend.map(m => m.completed);

  const lineData = {
    labels: lineLabels,
    datasets: [
      {
        label: 'Submitted',
        data: submitted,
        borderColor: '#8B1218',
        backgroundColor: 'rgba(139,18,24,0.12)',
        borderWidth: 2,
        pointBackgroundColor: '#8B1218',
        pointRadius: 4,
        pointHoverRadius: 6,
        fill: true,
        tension: 0.4,
      },
      {
        label: 'Completed',
        data: completed,
        borderColor: '#10B981',
        backgroundColor: 'rgba(16,185,129,0.08)',
        borderWidth: 2,
        pointBackgroundColor: '#10B981',
        pointRadius: 4,
        pointHoverRadius: 6,
        fill: true,
        tension: 0.4,
      },
    ],
  };

  const lineOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: { mode: 'index', intersect: false },
    },
    scales: {
      x: { grid: { display: false }, ticks: { font: { family: 'Inter', size: 11 } } },
      y: {
        beginAtZero: true,
        ticks: { stepSize: 2, font: { family: 'Inter', size: 11 } },
        grid: { color: 'rgba(0,0,0,0.05)' },
      },
    },
  };

  /* ── Doughnut chart data ── */
  const doughnutColors = status_chart.map(s => STATUS_COLORS[s.status] || '#ccc');
  const doughnutData = {
    labels: status_chart.map(s => STATUS_LABELS[s.status] || s.status),
    datasets: [{
      data: status_chart.map(s => s.count),
      backgroundColor: doughnutColors,
      borderWidth: 3,
      borderColor: '#fff',
      hoverOffset: 6,
    }],
  };

  const doughnutOptions = {
    responsive: true,
    maintainAspectRatio: false,
    cutout: '68%',
    plugins: {
      legend: { display: false },
      tooltip: { callbacks: { label: ctx => ` ${ctx.label}: ${ctx.raw}` } },
    },
  };

  /* ── CSV Export handler (client-side, works immediately) ── */
  const handleExport = () => {
    setExporting(true);
    try {
      const rows = [
        ['Title', 'Instructor', 'Department', 'Status', 'Submitted'],
        ...recent_proposals.map(p => [
          `"${(p.title || '').replace(/"/g, '""')}"`,
          `"${[p.first_name, p.last_name].filter(Boolean).join(' ')}"`,
          `"${p.department || ''}"`,
          STATUS_LABELS[p.status] || p.status,
          p.submitted_at ? new Date(p.submitted_at).toLocaleDateString() : 'N/A',
        ]),
      ];
      const csv = rows.map(r => r.join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `evsu-research-report-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Report exported successfully.');
    } catch {
      toast.error('Failed to export report.');
    } finally {
      setExporting(false);
    }
  };

  const userName = [user?.first_name, user?.last_name].filter(Boolean).join(' ') || 'System';
  const roleLabel = ROLE_LABELS[user?.role] || 'User';

  return (
    <div style={{ padding: 'var(--space-8)' }}>

      {/* ── Page Header ── */}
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
          <Link to="/proposals/create" className="btn btn--primary">
            <i className="fas fa-plus" /> New Proposal
          </Link>
        </div>
      </div>

      {/* ── Stat Cards ── */}
      <div className="stat-cards animate-in">
        <StatCard
          icon="fa-chalkboard-teacher"
          iconBg="rgba(139,18,24,0.12)"
          iconColor="var(--color-primary)"
          borderColor="var(--color-primary)"
          label="Total Instructors"
          value={stats.total_instructors}
          to="/instructors"
        />
        <StatCard
          icon="fa-file-alt"
          iconBg="rgba(249,115,22,0.12)"
          iconColor="#F97316"
          borderColor="#F97316"
          label="Total Proposals"
          value={stats.total_proposals}
          trend={proposalTrend.value}
          trendLabel="vs last month"
          trendUp={proposalTrend.up}
          to="/proposals"
        />
        <StatCard
          icon="fa-clock"
          iconBg="rgba(245,158,11,0.12)"
          iconColor="var(--color-accent-vivid)"
          borderColor="var(--color-accent-vivid)"
          label="Pending Reviews"
          value={stats.pending_reviews}
          to="/reviews"
        />
        <StatCard
          icon="fa-check-circle"
          iconBg="rgba(16,185,129,0.12)"
          iconColor="var(--color-success)"
          borderColor="var(--color-success)"
          label="Completed Projects"
          value={stats.completed}
          trend={String(thisMonthData.completed)}
          trendLabel="this month"
          trendUp={thisMonthData.completed >= prevMonthData.completed}
        />
      </div>

      {/* ── Charts Row ── */}
      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 'var(--space-5)', marginBottom: 'var(--space-5)' }}>

        {/* Line Chart — Proposals Over Time */}
        <div className="card" style={{ padding: 'var(--space-6)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-4)' }}>
            <h3 className="card__title">Proposals Over Time <span style={{ fontWeight: 400, color: 'var(--text-muted)', fontSize: '0.8rem' }}>({displayYear})</span></h3>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                className={`btn btn--sm ${yearMode === 'this' ? 'btn--outline' : 'btn--ghost'}`}
                style={{ padding: '4px 14px', fontSize: '0.75rem' }}
                onClick={() => setYearMode('this')}
              >This Year</button>
              <button
                className={`btn btn--sm ${yearMode === 'last' ? 'btn--outline' : 'btn--ghost'}`}
                style={{ padding: '4px 14px', fontSize: '0.75rem' }}
                onClick={() => setYearMode('last')}
              >Last Year</button>
            </div>
          </div>

          {/* Custom legend */}
          <div style={{ display: 'flex', gap: 16, marginBottom: 'var(--space-3)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#8B1218', display: 'inline-block' }} />
              Submitted
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#10B981', display: 'inline-block' }} />
              Completed
            </div>
          </div>

          <div style={{ height: 260 }}>
            <Line data={lineData} options={lineOptions} />
          </div>
        </div>

        {/* Doughnut Chart — Status Distribution */}
        <div className="card" style={{ padding: 'var(--space-6)' }}>
          <h3 className="card__title" style={{ marginBottom: 'var(--space-5)' }}>Status Distribution</h3>

          <div style={{ height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {status_chart.length > 0
              ? <Doughnut data={doughnutData} options={doughnutOptions} />
              : <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>No data yet</p>
            }
          </div>

          {/* Legend grid */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 8px', marginTop: 'var(--space-4)' }}>
            {[
              ['draft', '#6B7280'], ['submitted', '#EF4444'],
              ['under_review', '#F59E0B'], ['approved', '#10B981'],
              ['rejected', '#EF4444'], ['ongoing', '#06B6D4'],
              ['completed', '#8B5CF6'],
            ].map(([key, color]) => (
              <div key={key} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, flexShrink: 0 }} />
                {STATUS_LABELS[key]}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Recent Proposals Table ── */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'var(--space-5) var(--space-6)' }}>
          <h3 className="card__title">Recent Proposals</h3>
          <Link to="/proposals" className="btn btn--ghost btn--sm">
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
              ) : recent_proposals.map(p => {
                const initials = getInitials(p.first_name, p.last_name);
                const bgColor = avatarColor(p.first_name + p.last_name);
                const name = [p.first_name, p.last_name].filter(Boolean).join(' ');
                const titleText = p.title?.length > 55 ? p.title.substring(0, 55) + '…' : p.title;
                const dateVal = p.submitted_at || p.created_at;

                return (
                  <tr key={p.id} className="animate-in">
                    <td style={{ paddingLeft: 'var(--space-6)', maxWidth: 280 }}>
                      <Link to={`/proposals/${p.id}`} style={{ color: 'var(--text-primary)', fontWeight: 500, fontSize: 'var(--text-sm)' }}>
                        {titleText}
                      </Link>
                    </td>
                    <td>
                      <div className="table__user">
                        <div
                          className="table__user-avatar table__user-avatar--placeholder"
                          style={{ background: bgColor, color: '#fff', fontWeight: 700, fontSize: '0.6875rem' }}
                        >
                          {initials}
                        </div>
                        <span className="table__user-name">{name}</span>
                      </div>
                    </td>
                    <td style={{ color: 'var(--text-secondary)' }}>{p.department}</td>
                    <td><StatusBadge status={p.status} /></td>
                    <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-xs)', whiteSpace: 'nowrap' }}>
                      {timeAgo(dateVal)}
                    </td>
                    <td>
                      <div className="table__actions" style={{ justifyContent: 'center' }}>
                        <Link
                          to={`/proposals/${p.id}`}
                          className="btn btn--ghost btn--icon btn--sm"
                          title="View"
                          data-tooltip="View"
                        >
                          <i className="fas fa-eye" />
                        </Link>
                        <Link
                          to={`/proposals/${p.id}`}
                          className="btn btn--ghost btn--icon btn--sm"
                          title="View Details"
                          data-tooltip="View Details"
                        >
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

    </div>
  );
}
