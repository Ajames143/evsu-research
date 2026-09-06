import { useState, useEffect, useCallback } from 'react';
import { STAGE_LABELS } from '../utils/constants.js';
import {
  Chart as ChartJS,
  ArcElement, Tooltip, Legend,
  CategoryScale, LinearScale, BarElement,
  PointElement, LineElement, Filler, Title,
} from 'chart.js';
import { Bar, Line, Pie } from 'react-chartjs-2';
import { reportsApi } from '../api/reportsApi';

ChartJS.register(
  ArcElement, Tooltip, Legend,
  CategoryScale, LinearScale, BarElement,
  PointElement, LineElement, Filler, Title,
);

/* ─────────────────── helpers ─────────────────── */
const fmtBudget = v =>
  !v || Number(v) === 0 ? '—' : '₱' + Number(v).toLocaleString();

const fmtDuration = v =>
  !v ? '—' : `${v} days`;

const fmtDays = v =>
  v === null || v === undefined ? '—' : `${v} days`;

/* Stat card configs — colors come from the design tokens in styles/tokens.css
   so a retheme only requires editing that one file. */
const STAT_CARDS = (p) => [
  {
    label: 'Total Proposals',
    value: p?.total ?? '—',
    icon: 'fas fa-file-alt',
    iconBg: 'var(--color-danger-light)',
    iconColor: 'var(--color-danger)',
    border: 'var(--color-danger)',
  },
  {
    label: 'Approval Rate',
    value: p?.approval_rate != null ? `${p.approval_rate}%` : '—',
    icon: 'fas fa-percent',
    iconBg: 'var(--color-success-light)',
    iconColor: 'var(--color-success)',
    border: 'var(--color-success)',
  },
  {
    label: 'Avg. Budget',
    value: fmtBudget(p?.avg_budget),
    icon: 'fas fa-coins',
    iconBg: 'var(--color-accent-light)',
    iconColor: 'var(--color-accent)',
    border: 'var(--color-accent)',
  },
  {
    label: 'Avg. Duration',
    value: fmtDuration(p?.avg_duration_days),
    icon: 'fas fa-calendar-check',
    iconBg: 'var(--color-warning-light)',
    iconColor: 'var(--color-warning)',
    border: 'var(--color-warning)',
  },
];

/* Turnaround stat card configs */
const TURNAROUND_CARDS = (t) => [
  {
    label: 'Avg. Review Time',
    value: fmtDays(t?.avg_review_days),
    icon: 'fas fa-hourglass-half',
    iconBg: 'var(--color-info-light)',
    iconColor: 'var(--color-info)',
    border: 'var(--color-info)',
  },
  {
    label: 'Avg. Completion Time',
    value: fmtDays(t?.avg_completion_days),
    icon: 'fas fa-flag-checkered',
    iconBg: 'var(--color-primary-light)',
    iconColor: 'var(--color-primary)',
    border: 'var(--color-primary)',
  },
];

/* Chart.js paints on <canvas>, which can't resolve CSS var() — resolve the
   tokens once to their computed hex/rgba so chart colors still come from
   styles/tokens.css instead of duplicating literals here. */
const cssVar = (name, fallback) => {
  if (typeof window === 'undefined') return fallback;
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
};
const CHART_COLORS = {
  success: cssVar('--color-success', '#4E8A6E'),
  successLight: cssVar('--color-success-light', 'rgba(78,138,110,0.10)'),
  warning: cssVar('--color-warning', '#B07030'),
  info: cssVar('--color-info', '#4A7FA0'),
  accent: cssVar('--color-accent', '#A07830'),
  primary: cssVar('--color-primary', '#7C3338'),
  borderSubtle: cssVar('--border-color-subtle', '#EDE9E2'),
  bgCard: cssVar('--bg-card', '#FFFFFF'),
};

/* Chart options */
const BAR_OPTS = {
  responsive: true,
  maintainAspectRatio: true,
  plugins: { legend: { position: 'top', labels: { font: { size: 11 }, boxWidth: 10 } } },
  scales: {
    x: { grid: { display: false }, ticks: { font: { size: 10 } } },
    y: { beginAtZero: true, ticks: { stepSize: 1, font: { size: 10 } }, grid: { color: CHART_COLORS.borderSubtle } },
  },
};

const LINE_OPTS = {
  responsive: true,
  maintainAspectRatio: true,
  plugins: { legend: { position: 'top', labels: { font: { size: 11 }, boxWidth: 10 } } },
  scales: {
    x: { grid: { display: false }, ticks: { font: { size: 10 } } },
    y: { beginAtZero: true, ticks: { stepSize: 0.5, font: { size: 10 } }, grid: { color: CHART_COLORS.borderSubtle } },
  },
};

const PIE_OPTS = {
  responsive: true,
  plugins: {
    legend: {
      position: 'bottom',
      labels: { font: { size: 11 }, boxWidth: 12, padding: 16 },
    },
  },
};

/* ─────────────────── component ─────────────────── */
export default function Reports() {
  const [year, setYear] = useState('');
  const [department, setDepartment] = useState('');
  const [stage, setStage] = useState('');

  const [stats, setStats] = useState(null);
  const [depts, setDepts] = useState([]);
  const [trend, setTrend] = useState([]);
  const [budgetD, setBudgetD] = useState(null);
  const [turnaround, setTurnaround] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [exportingPdf, setExportingPdf] = useState(false);

  const fetchAll = useCallback(() => {
    setLoading(true); setError('');
    const q = new URLSearchParams();
    if (year) q.set('year', year);
    if (department) q.set('department', department);
    if (stage) q.set('stage', stage);
    const qs = q.toString() ? '?' + q : '';

    Promise.all([
      reportsApi.stats(Object.fromEntries(q)),
      reportsApi.byDepartment(Object.fromEntries(q)),
      reportsApi.monthlyTrend(year ? { year } : {}),
      reportsApi.budgetDistribution(),
      reportsApi.turnaround(Object.fromEntries(q)),
    ])
      .then(([s, d, t, b, ta]) => {
        setStats(s.data);
        setDepts(d.data);
        setTrend(t.data);
        setBudgetD(b.data);
        setTurnaround(ta.data);
      })
      .catch(e => setError(e.response?.data?.error || 'Failed to load reports.'))
      .finally(() => setLoading(false));
  }, [year, department, stage]);

  useEffect(() => { fetchAll(); }, [fetchAll]);
  useEffect(() => { document.title = 'Reports & Analytics | EVSU RMEIMS'; }, []);

  const proposals = stats?.proposals || {};
  const years = stats?.years || [];
  const departments = stats?.departments || [];

  const handleExportExcel = () => {
    const q = new URLSearchParams();
    if (year) q.set('year', year);
    if (department) q.set('department', department);
    if (stage) q.set('stage', stage);
    window.open(reportsApi.exportExcelUrl(Object.fromEntries(q)), '_blank');
  };

  /**
   * html2pdf pulls in html2canvas and jsPDF — together the largest dependency
   * on the page, and only ever needed by this one button. Importing it here
   * rather than at the top keeps it out of the chunk that loads when someone
   * merely opens Reports; the first click fetches it, the browser caches it
   * from then on.
   */
  const handleExportPdf = async () => {
    const element = document.getElementById('reports-content');
    if (!element) return;

    setExportingPdf(true);
    try {
      const { default: html2pdf } = await import('html2pdf.js');
      const opt = {
        margin: 0.5,
        filename: `evsu-research-reports-${new Date().toISOString().slice(0, 10)}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'in', format: 'a4', orientation: 'landscape' }
      };
      await html2pdf().set(opt).from(element).save();
    } catch {
      setError('Could not build the PDF. Please try again.');
    } finally {
      setExportingPdf(false);
    }
  };

  /* ── Chart Datasets ── */
  const barDeptData = {
    labels: depts.map(d => d.department?.length > 18 ? d.department.slice(0, 18) + '…' : d.department),
    datasets: [
      { label: 'Total', data: depts.map(d => Number(d.total)), backgroundColor: CHART_COLORS.info, borderRadius: 3 },
      { label: 'Completed', data: depts.map(d => Number(d.completed)), backgroundColor: CHART_COLORS.success, borderRadius: 3 },
    ],
  };

  const lineMonthData = {
    labels: trend.map(t => t.label),
    datasets: [{
      label: 'Submissions',
      data: trend.map(t => t.submissions),
      borderColor: CHART_COLORS.success,
      backgroundColor: CHART_COLORS.successLight,
      fill: true,
      tension: 0.4,
      pointBackgroundColor: CHART_COLORS.success,
      pointRadius: 4,
      pointHoverRadius: 6,
    }],
  };

  const pieData = {
    labels: ['Below ₱100k', '₱100k–₱200k', '₱200k–₱500k', 'Above ₱500k'],
    datasets: [{
      data: budgetD
        ? [budgetD.below_100k, budgetD.b100k_200k, budgetD.b200k_500k, budgetD.above_500k].map(Number)
        : [0, 0, 0, 0],
      backgroundColor: [CHART_COLORS.warning, CHART_COLORS.success, CHART_COLORS.primary, CHART_COLORS.accent],
      borderWidth: 2,
      borderColor: CHART_COLORS.bgCard,
    }],
  };

  return (
    <div id="reports-content" style={{ padding: '32px' }}>

      {/* ── Header ── */}
      <div className="content__header">
        <div>
          <h1 className="content__title">Reports &amp; Analytics</h1>
          <p className="content__subtitle">Comprehensive overview of research activities across all departments.</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn btn--ghost" style={{ fontSize: '0.8125rem' }} onClick={handleExportPdf} disabled={exportingPdf}>
            {exportingPdf
              ? <><i className="fas fa-spinner fa-spin" /> Preparing…</>
              : <><i className="fas fa-file-pdf" /> Export PDF</>}
          </button>
          <button className="btn btn--primary" style={{ fontSize: '0.8125rem' }} onClick={handleExportExcel}>
            <i className="fas fa-file-excel" /> Export Excel
          </button>
        </div>
      </div>

      {error && <div className="alert alert--danger" style={{ marginBottom: 20 }}>{error}</div>}

      {/* ── Filters ── */}
      <div className="card" style={{ padding: '20px 24px', marginBottom: 24 }}>
        <div className="grid-auto grid-auto--sm" style={{ gap: 16 }}>
          {/* Academic Year */}
          <div>
            <label htmlFor="filter-year" style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
              Academic Year
            </label>
            <div style={{ position: 'relative' }}>
              <select
                id="filter-year"
                className="form-input"
                value={year}
                onChange={e => setYear(e.target.value)}
                style={{ appearance: 'none', paddingRight: 32 }}
              >
                <option value="">All Years</option>
                {years.map(y => <option key={y} value={y}>{y}</option>)}
              </select>
              <i className="fas fa-chevron-down" style={{
                position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                color: 'var(--text-muted)', fontSize: '0.7rem', pointerEvents: 'none',
              }} />
            </div>
          </div>

          {/* Department */}
          <div>
            <label htmlFor="filter-department" style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
              Department
            </label>
            <div style={{ position: 'relative' }}>
              <select
                id="filter-department"
                className="form-input"
                value={department}
                onChange={e => setDepartment(e.target.value)}
                style={{ appearance: 'none', paddingRight: 32 }}
              >
                <option value="">All Departments</option>
                {departments.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
              <i className="fas fa-chevron-down" style={{
                position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                color: 'var(--text-muted)', fontSize: '0.7rem', pointerEvents: 'none',
              }} />
            </div>
          </div>

          {/* Status */}
          <div>
            <label htmlFor="filter-stage" style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
              Stage
            </label>
            <div style={{ position: 'relative' }}>
              <select
                id="filter-stage"
                className="form-input"
                value={stage}
                onChange={e => setStage(e.target.value)}
                style={{ appearance: 'none', paddingRight: 32 }}
              >
                <option value="">All Stages</option>
                <option value="draft">Draft</option>
                <option value="submitted">Submitted</option>
                <option value="research_hearing">Research Hearing</option>
                <option value="in_house_review">In-House Review</option>
                <option value="revision">Revision</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
                <option value="ongoing">Ongoing</option>
                <option value="completed">Completed</option>
              </select>
              <i className="fas fa-chevron-down" style={{
                position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
                color: 'var(--text-muted)', fontSize: '0.7rem', pointerEvents: 'none',
              }} />
            </div>
          </div>
        </div>
      </div>

      {/* ── Stat Cards ── */}
      <div className="grid-auto" style={{ '--grid-min': '11rem', gap: 16, marginBottom: 16 }}>
        {STAT_CARDS(proposals).map(card => (
          <div key={card.label} style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderTop: `3px solid ${card.border}`,
            borderRadius: 12,
            padding: '18px 20px',
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            boxShadow: '0 1px 4px rgba(0,0,0,0.05)',
            transition: 'box-shadow 0.2s',
          }}>
            <div style={{
              width: 44, height: 44, borderRadius: 10,
              background: card.iconBg, color: card.iconColor,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '1.125rem', flexShrink: 0,
            }}>
              <i className={card.icon} />
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 500, marginBottom: 2 }}>
                {card.label}
              </div>
              <div style={{
                fontSize: '1.5rem', fontWeight: 800,
                color: 'var(--text-primary)', lineHeight: 1.1,
                fontFamily: 'Outfit, sans-serif',
              }}>
                {loading ? '—' : card.value}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* ── Turnaround Stat Cards ── */}
      <div className="split split--even" style={{ gap: 16, marginBottom: 24 }}>
        {TURNAROUND_CARDS(turnaround).map(card => (
          <div key={card.label} style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderTop: `3px solid ${card.border}`,
            borderRadius: 12,
            padding: '18px 20px',
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            boxShadow: '0 1px 4px rgba(0,0,0,0.05)',
          }}>
            <div style={{
              width: 44, height: 44, borderRadius: 10,
              background: card.iconBg, color: card.iconColor,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '1.125rem', flexShrink: 0,
            }}>
              <i className={card.icon} />
            </div>
            <div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 500, marginBottom: 2 }}>
                {card.label}
              </div>
              <div style={{
                fontSize: '1.5rem', fontWeight: 800,
                color: 'var(--text-primary)', lineHeight: 1.1,
                fontFamily: 'Outfit, sans-serif',
              }}>
                {loading ? '—' : card.value}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* ── Charts Row 1 ── */}
      <div className="split split--even" style={{ gap: 20, marginBottom: 20 }}>

        {/* Proposals by Department */}
        <div className="card" style={{ padding: '20px 24px' }}>
          <h3 style={{ fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 16 }}>
            Proposals by Department
          </h3>
          {loading
            ? <div style={{ height: 220, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div className="spinner" />
            </div>
            : <Bar data={barDeptData} options={BAR_OPTS} height={220} />}
        </div>

        {/* Monthly Submission Trend */}
        <div className="card" style={{ padding: '20px 24px' }}>
          <h3 style={{ fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 16 }}>
            Monthly Submission Trend
          </h3>
          {loading
            ? <div style={{ height: 220, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div className="spinner" />
            </div>
            : <Line data={lineMonthData} options={LINE_OPTS} height={220} />}
        </div>
      </div>

      {/* ── Charts Row 2 ── */}
      <div className="split split--even" style={{ gap: 20 }}>

        {/* Budget Distribution */}
        <div className="card" style={{ padding: '20px 24px' }}>
          <h3 style={{ fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: 16 }}>
            Budget Distribution
          </h3>
          {loading
            ? <div style={{ height: 260, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <div className="spinner" />
            </div>
            : <div style={{ maxWidth: 280, margin: '0 auto' }}>
              <Pie data={pieData} options={PIE_OPTS} />
            </div>}
        </div>

        {/* Department Summary Table */}
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border-color)' }}>
            <h3 style={{ fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
              Department Summary
            </h3>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
              <thead>
                <tr>
                  {['Department', 'Total', 'Completed', 'Rate'].map(h => (
                    <th key={h} style={{
                      background: 'var(--text-muted)', color: 'var(--text-inverse)',
                      padding: '10px 16px', textAlign: 'left',
                      fontSize: '0.6875rem', fontWeight: 600,
                      textTransform: 'uppercase', letterSpacing: '0.06em',
                      whiteSpace: 'nowrap',
                    }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading
                  ? <tr><td colSpan={4} style={{ padding: 32, textAlign: 'center' }}><div className="spinner" style={{ margin: '0 auto' }} /></td></tr>
                  : depts.filter(d => Number(d.total) > 0).map(d => {
                    const rate = Number(d.rate) || 0;
                    return (
                      <tr key={d.department} style={{ borderBottom: '1px solid var(--border-color-subtle)' }}>
                        <td style={{ padding: '12px 16px', fontWeight: 500, color: 'var(--text-primary)' }}>{d.department}</td>
                        <td style={{ padding: '12px 16px', color: 'var(--text-secondary)' }}>{d.total}</td>
                        <td style={{ padding: '12px 16px', color: Number(d.completed) > 0 ? 'var(--color-info)' : 'var(--text-muted)', fontWeight: 600 }}>
                          {d.completed}
                        </td>
                        <td style={{ padding: '12px 16px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <div style={{ flex: 1, height: 4, background: 'var(--border-color)', borderRadius: 99, overflow: 'hidden', minWidth: 60 }}>
                              <div style={{
                                width: `${rate}%`, height: '100%',
                                background: rate > 0 ? 'var(--color-primary)' : 'var(--border-color)',
                                borderRadius: 99,
                              }} />
                            </div>
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 500, whiteSpace: 'nowrap', minWidth: 32 }}>
                              {rate}%
                            </span>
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

      {/* ── Stalled Proposals ── */}
      <div className="card" style={{ padding: 0, overflow: 'hidden', marginTop: 20 }}>
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--border-color)' }}>
          <h3 style={{ fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
            Stalled Proposals
          </h3>
          <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '4px 0 0' }}>
            Pending review for more than {turnaround?.stalled_threshold_days ?? 14} days.
          </p>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
            <thead>
              <tr>
                {['Title', 'Instructor', 'Department', 'Status', 'Days Pending'].map(h => (
                  <th key={h} style={{
                    background: 'var(--text-muted)', color: 'var(--text-inverse)',
                    padding: '10px 16px', textAlign: 'left',
                    fontSize: '0.6875rem', fontWeight: 600,
                    textTransform: 'uppercase', letterSpacing: '0.06em',
                    whiteSpace: 'nowrap',
                  }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading
                ? <tr><td colSpan={5} style={{ padding: 32, textAlign: 'center' }}><div className="spinner" style={{ margin: '0 auto' }} /></td></tr>
                : (turnaround?.stalled?.length ?? 0) === 0
                  ? <tr><td colSpan={5} style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)' }}>No stalled proposals — nice work.</td></tr>
                  : turnaround.stalled.map(r => (
                    <tr key={r.id} style={{ borderBottom: '1px solid var(--border-color-subtle)' }}>
                      <td style={{ padding: '12px 16px', fontWeight: 500, color: 'var(--text-primary)' }}>{r.title}</td>
                      <td style={{ padding: '12px 16px', color: 'var(--text-secondary)' }}>{r.instructor}</td>
                      <td style={{ padding: '12px 16px', color: 'var(--text-secondary)' }}>{r.department}</td>
                      <td style={{ padding: '12px 16px', color: 'var(--text-secondary)', textTransform: 'capitalize' }}>{STAGE_LABELS[r.stage] || r.stage}</td>
                      <td style={{ padding: '12px 16px', color: 'var(--color-danger)', fontWeight: 600 }}>{r.days_pending} days</td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
