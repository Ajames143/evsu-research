import { useState } from 'react';
import { useFetch } from './useFetch.js';
import { useToast } from '../components/ui/Toast.jsx';
import { STAGE_COLORS, STAGE_LABELS } from '../utils/constants.js';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * useDashboardStats
 * Encapsulates all data-fetching, chart config, trend computation,
 * and CSV export for the Dashboard page.
 */
export function useDashboardStats() {
  const toast = useToast();
  const [yearMode, setYearMode] = useState('this'); // 'this' | 'last'
  const [exporting, setExporting] = useState(false);

  const thisYear = new Date().getFullYear();
  const fetchYear = yearMode === 'last' ? thisYear - 1 : thisYear;
  const { data, loading, error } = useFetch(`/dashboard/stats?year=${fetchYear}`);

  const {
    stats = {},
    stage_chart = [],
    recent_proposals = [],
    monthly_trend = [],
    year: displayYear = thisYear,
  } = data || {};

  /* ── Trend computation ────────────────────────────────────────── */
  const currentMonth  = new Date().getMonth();
  const thisMonthData = monthly_trend[currentMonth]     || { submitted: 0, completed: 0 };
  const prevMonthData = monthly_trend[currentMonth - 1] || { submitted: 0, completed: 0 };

  function computeTrend(current, previous) {
    if (previous === 0) return current > 0 ? { value: `+${current}`, up: true } : { value: '0', up: true };
    const pct = Math.round(((current - previous) / previous) * 100);
    return { value: `${Math.abs(pct)}%`, up: pct >= 0 };
  }

  const proposalTrend = computeTrend(thisMonthData.submitted, prevMonthData.submitted);

  /* ── Line chart config ────────────────────────────────────────── */
  const lineData = {
    labels: MONTHS,
    datasets: [
      {
        label: 'Submitted',
        data: monthly_trend.map((m) => m.submitted),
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
        data: monthly_trend.map((m) => m.completed),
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

  /* ── Doughnut chart config ────────────────────────────────────── */
  const doughnutData = {
    labels: stage_chart.map((s) => STAGE_LABELS[s.stage] || s.stage),
    datasets: [{
      data: stage_chart.map((s) => s.count),
      backgroundColor: stage_chart.map((s) => STAGE_COLORS[s.stage] || '#ccc'),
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
      tooltip: { callbacks: { label: (ctx) => ` ${ctx.label}: ${ctx.raw}` } },
    },
  };

  /* ── CSV export ───────────────────────────────────────────────── */

  /**
   * Neutralise spreadsheet formula injection for CSV cells.
   * Mirrors server/infrastructure/reportWorkbook.js → safeCell().
   * Excel/LibreOffice treat any cell starting with =, +, -, @, Tab or CR as a
   * formula; prefixing an apostrophe forces the value to plain text.
   */
  const safeCell = (value) => {
    if (typeof value !== 'string') return value ?? '';
    return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  };

  /** Wrap a sanitised value in CSV double-quotes, escaping internal quotes. */
  const csvQuote = (value) => `"${safeCell(String(value ?? '')).replace(/"/g, '""')}"`;

  const handleExport = () => {
    setExporting(true);
    try {
      const rows = [
        ['Title', 'Instructor', 'Department', 'Stage', 'Submitted'],
        ...recent_proposals.map((p) => [
          csvQuote(p.title || ''),
          csvQuote([p.first_name, p.last_name].filter(Boolean).join(' ')),
          csvQuote(p.department || ''),
          safeCell(STAGE_LABELS[p.stage] || p.stage || ''),
          p.submitted_at ? new Date(p.submitted_at).toLocaleDateString() : 'N/A',
        ]),
      ];
      const csv  = rows.map((r) => r.join(',')).join('\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement('a');
      a.href     = url;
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

  return {
    // fetch state
    loading, error,
    // data
    stats, stage_chart, recent_proposals, displayYear,
    // trends
    proposalTrend, thisMonthData, prevMonthData,
    // chart configs
    lineData, lineOptions, doughnutData, doughnutOptions,
    // year toggle
    yearMode, setYearMode,
    // export
    exporting, handleExport,
  };
}
