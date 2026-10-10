import { useMemo } from 'react';
import {
  Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip,
} from 'chart.js';
import { Line } from 'react-chartjs-2';
import { Panel, EmptyNote } from './Panel.jsx';
import { SkeletonChart } from './Skeleton.jsx';
import { CHART_SERIES } from '../../utils/constants.js';
import LoadError from './LoadError.jsx';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, Filler, Tooltip);

/**
 * Analytics for a filtered list, fed by a module's GET /<module>/analytics.
 *
 * The payload shape is the same for every module:
 *   { total, kpis: [{ key, label, value, unit? }],
 *     byField: { [field]: [{ value, count }] },
 *     trend: { group, points: [{ period, count, sum }] },
 *     numeric: { [field]: { sum, avg, min, max } } }
 *
 * The page decides which breakdowns to draw and how to label their values.
 * A breakdown or the trend can measure `count` (default) or `sum` (pesos).
 * Clicking a bar calls `onSelect(field, value)` — the page applies it as a
 * filter, so the list and every panel narrow together.
 */

const TREND_GROUPS = [
  { key: 'month', label: 'Month' },
  { key: 'quarter', label: 'Quarter' },
  { key: 'year', label: 'Year' },
];

const peso = (v) => `₱${Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`;

/** ₱1.29M — a KPI tile is too narrow for a seven-digit amount; the full figure is the tooltip. */
const pesoCompact = (v) => `₱${Number(v || 0).toLocaleString('en-PH', { notation: 'compact', maximumFractionDigits: 2 })}`;

function formatKpi(kpi) {
  if (kpi.value === null || kpi.value === undefined) return '—';
  if (kpi.unit === '%') return `${kpi.value}%`;
  if (kpi.unit === 'peso') return pesoCompact(kpi.value);
  if (kpi.unit === 'days') return `${kpi.value}d`;
  return Number(kpi.value).toLocaleString();
}

/** Canvas cannot read CSS variables, so resolve the token when the chart renders. */
function cssVar(name, fallback) {
  if (typeof window === 'undefined') return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

const measure = (row, metric) => (metric === 'sum' ? Number(row.sum || 0) : row.count);
const formatMeasure = (value, metric) => (metric === 'sum' ? pesoCompact(value) : value);

function Breakdown({ field, title, hint, rows, labelOf, selected, onSelect, metric = 'count' }) {
  const max = Math.max(1, ...rows.map(r => measure(r, metric)));
  return (
    <Panel title={title} hint={hint}>
      {rows.length === 0 ? (
        <EmptyNote>Nothing recorded for this selection.</EmptyNote>
      ) : (
        <ul className="breakdown">
          {rows.map(r => {
            const label = labelOf ? labelOf(r.value) : r.value;
            const isSelected = selected.includes(String(r.value));
            return (
              <li key={r.value}>
                <button
                  type="button"
                  className={`breakdown__row${isSelected ? ' breakdown__row--selected' : ''}`}
                  aria-pressed={isSelected}
                  disabled={!onSelect}
                  title={onSelect ? `Filter by ${label}` : undefined}
                  onClick={() => onSelect?.(field, String(r.value))}
                >
                  <span className="breakdown__label">{label}</span>
                  <span className="breakdown__track">
                    <span className="breakdown__fill" style={{ width: `${(100 * measure(r, metric)) / max}%` }} />
                  </span>
                  <span className="breakdown__value" title={metric === 'sum' ? `${peso(r.sum)} · ${r.count}` : undefined}>
                    {formatMeasure(measure(r, metric), metric)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function Trend({ trend, onGroupChange, title, metric = 'count', hint }) {
  const points = trend?.points || [];
  const chart = useMemo(() => {
    const primary = cssVar('--color-primary', CHART_SERIES.primary);
    const fillColor = cssVar('--color-primary-light', 'rgba(124, 26, 34, 0.08)');
    const muted = cssVar('--text-muted', '#6B7280');
    const grid = cssVar('--border-color-subtle', CHART_SERIES.track);
    return {
      data: {
        labels: points.map(p => p.period),
        datasets: [{
          label: title,
          data: points.map(p => (metric === 'sum' ? p.sum : p.count)),
          borderColor: primary,
          backgroundColor: fillColor,
          fill: true,
          tension: 0.3,
          pointRadius: points.length > 24 ? 0 : 3,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: metric === 'sum'
              ? {
                label: (ctx) => peso(ctx.parsed.y),
                afterLabel: (ctx) => `${points[ctx.dataIndex]?.count} record(s)`,
              }
              : { afterLabel: (ctx) => `Budget: ${peso(points[ctx.dataIndex]?.sum)}` },
          },
        },
        scales: {
          x: { ticks: { color: muted }, grid: { display: false } },
          y: {
            beginAtZero: true,
            ticks: { color: muted, precision: 0, ...(metric === 'sum' ? { callback: v => pesoCompact(v) } : {}) },
            grid: { color: grid },
          },
        },
      },
    };
  }, [points, metric, title]);

  return (
    <Panel
      title={title}
      hint={hint}
      action={onGroupChange && (
        <div className="segmented" role="group" aria-label="Group trend by">
          {TREND_GROUPS.map(g => (
            <button
              key={g.key}
              type="button"
              className={`segmented__btn${trend?.group === g.key ? ' segmented__btn--active' : ''}`}
              aria-pressed={trend?.group === g.key}
              onClick={() => onGroupChange(g.key)}
            >
              {g.label}
            </button>
          ))}
        </div>
      )}
    >
      {points.length === 0 ? (
        <EmptyNote>Nothing recorded in this selection.</EmptyNote>
      ) : (
        <div className="analytics-trend">
          <Line data={chart.data} options={chart.options} aria-label={`${title} chart`} role="img" />
        </div>
      )}
    </Panel>
  );
}

export default function AnalyticsPanel({
  data,
  loading,
  error,
  breakdowns = [],
  selected = {},
  onSelect,
  onGroupChange,
  trendTitle = 'Trend',
  trendHint,
  trendMetric = 'count',
  budgetField = null,
  kpisOnly = false,
}) {
  if (error) {
    return <LoadError message={error} />;
  }

  if (loading && !data) {
    return (
      <div className="analytics" aria-busy="true">
        {kpisOnly ? <SkeletonChart /> : (
          <div className="analytics__grid">
            {Array.from({ length: 4 }, (_, i) => <SkeletonChart key={i} />)}
          </div>
        )}
      </div>
    );
  }

  if (!data) return null;

  const budget = budgetField ? data.numeric?.[budgetField] : null;
  const kpis = [
    ...data.kpis,
    ...(budget ? [{ key: 'budget_sum', label: 'Total budget', value: budget.sum, unit: 'peso' }] : []),
  ];

  return (
    <div className={`analytics${loading ? ' analytics--refreshing' : ''}`} aria-busy={loading || undefined}>
      <div className="card metrics-strip analytics__kpis">
        {kpis.map(k => (
          <div key={k.key} className="metric">
            <span className="metric__label">{k.label}</span>
            <span className="metric__value" title={k.unit === 'peso' ? peso(k.value) : undefined}>{formatKpi(k)}</span>
            {k.key === 'budget_sum' && budget.avg !== null && (
              <span className="metric__caption">avg {peso(budget.avg)}</span>
            )}
          </div>
        ))}
      </div>

      {kpisOnly ? null : data.total === 0 ? (
        <div className="card">
          <EmptyNote icon="fa-filter">No records match these filters. Clear a filter to widen the selection.</EmptyNote>
        </div>
      ) : (
        <div className="analytics__grid">
          <div className="analytics__wide">
            <Trend trend={data.trend} onGroupChange={onGroupChange} title={trendTitle} hint={trendHint} metric={trendMetric} />
          </div>
          {breakdowns.map(b => (
            <Breakdown
              key={b.key}
              field={b.key}
              title={b.title}
              hint={b.hint}
              rows={data.byField?.[b.key] || []}
              labelOf={b.label}
              selected={selected[b.key] || []}
              metric={b.metric}
              onSelect={b.filterable === false ? undefined : onSelect}
            />
          ))}
        </div>
      )}
    </div>
  );
}
