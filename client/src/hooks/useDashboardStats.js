import { useEffect, useState } from 'react';
import { useFetch } from './useFetch.js';
import { useLiveRefresh } from './useLiveRefresh.js';
import { useToast } from '../components/ui/Toast.jsx';
import { dashboardApi } from '../api/dashboardApi.js';
import { saveBlobResponse, todayStamp } from '../utils/download.js';
import { STAGE_COLORS, STAGE_LABELS } from '../utils/constants.js';

/** Every kind of record a dashboard figure counts (server/middleware/liveChanges.js). */
export const DASHBOARD_ENTITIES = [
  'research', 'faculty', 'verification', 'publication', 'presentation',
  'tech_transfer', 'commercialization', 'policy', 'outcome',
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * useDashboardStats
 * Encapsulates all data-fetching, chart config, trend computation,
 * and Excel export for the Dashboard page.
 */
export function useDashboardStats() {
  const toast = useToast();
  const [yearMode, setYearMode] = useState('this'); // 'this' | 'last'
  const [exporting, setExporting] = useState(false);

  const thisYear = new Date().getFullYear();
  const fetchYear = yearMode === 'last' ? thisYear - 1 : thisYear;
  const { data, loading, error, refresh } = useFetch(`/dashboard/stats?year=${fetchYear}`);

  // Re-fetch quietly when anyone submits or changes a record, so the tiles
  // follow along without a reload; the current figures stay on screen meanwhile.
  useLiveRefresh(DASHBOARD_ENTITIES, refresh);
  const [updatedAt, setUpdatedAt] = useState(null);
  useEffect(() => { if (data) setUpdatedAt(new Date()); }, [data]);

  const {
    stats = {},
    stage_chart = [],
    recent_proposals = [],
    research_progress = null,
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

  /* ── Bar chart config ─────────────────────────────────────────── */
  const barData = {
    labels: MONTHS,
    datasets: [
      {
        label: 'Submitted',
        data: monthly_trend.map((m) => m.submitted),
        backgroundColor: '#8B1218',
        hoverBackgroundColor: '#A6151C',
        borderRadius: 4,
        borderSkipped: false,
        maxBarThickness: 18,
      },
      {
        label: 'Completed',
        data: monthly_trend.map((m) => m.completed),
        backgroundColor: '#10B981',
        hoverBackgroundColor: '#34D399',
        borderRadius: 4,
        borderSkipped: false,
        maxBarThickness: 18,
      },
    ],
  };

  const barOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: { mode: 'index', intersect: false },
    },
    scales: {
      x: {
        grid: { display: false },
        ticks: { font: { family: 'Inter', size: 11 } },
      },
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

  /* ── Excel export ─────────────────────────────────────────────── */

  /**
   * The recent proposals as a styled .xlsx built by the server, so columns are
   * sized to their text — a CSV cannot carry column widths.
   */
  const handleExport = async () => {
    setExporting(true);
    try {
      const res = await dashboardApi.exportBlob();
      saveBlobResponse(res, `evsu-recent-proposals-${todayStamp()}.xlsx`);
      toast.success('Report exported successfully.');
    } catch {
      toast.error('Failed to export report.');
    } finally {
      setExporting(false);
    }
  };

  return {
    // fetch state
    loading, error, updatedAt,
    // data
    stats, stage_chart, recent_proposals, research_progress, displayYear,
    // trends
    proposalTrend, thisMonthData, prevMonthData,
    // chart configs
    barData, barOptions, doughnutData, doughnutOptions,
    // year toggle
    yearMode, setYearMode,
    // export
    exporting, handleExport,
  };
}
