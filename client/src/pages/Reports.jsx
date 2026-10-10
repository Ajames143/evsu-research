import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  STAGE_LABELS, TECH_TRANSFER_STAGES, COMMERCIALIZATION_STAGES,
  FUNDING_SOURCE_LABELS,
  PUBLICATION_INDEX_TYPES, PUBLICATION_INDEX_COLORS, parseIndexTypes,
} from '../utils/constants.js';
import { getInitials, avatarColor } from '../utils/helpers.js';
import { useOrgUnits } from '../hooks/useOrgUnits.js';
import { useFilters } from '../hooks/useFilters.js';
import FilterBar from '../components/ui/FilterBar.jsx';
import ResearchTrackDropdown, { TRACK_OPTIONS } from '../components/ui/ResearchTrackDropdown.jsx';
import QuarterYearFilter from '../components/ui/QuarterYearFilter.jsx';
import DateRangeFilter from '../components/ui/DateRangeFilter.jsx';
import {
  Chart as ChartJS,
  ArcElement, Tooltip, Legend,
  CategoryScale, LinearScale, BarElement,
  PointElement, LineElement, Filler, Title,
} from 'chart.js';
import { Bar, Line, Doughnut } from 'react-chartjs-2';
import { reportsApi } from '../api/reportsApi';
import { saveBlobResponse, todayStamp } from '../utils/download.js';

ChartJS.register(
  ArcElement, Tooltip, Legend,
  CategoryScale, LinearScale, BarElement,
  PointElement, LineElement, Filler, Title,
);

/* ─────────────────── helpers ─────────────────── */
const fmt = (v, prefix = '', suffix = '', empty = '—') =>
  v === null || v === undefined || v === 0 ? empty : `${prefix}${Number(v).toLocaleString()}${suffix}`;

const fmtBudget = v =>
  !v || Number(v) === 0 ? '—' : '₱' + Number(v).toLocaleString();

const fmtDays = v =>
  v === null || v === undefined ? '—' : `${Number(v).toLocaleString()} days`;

/* Resolve CSS vars for Chart.js (canvas can't use CSS var()) */
const cv = (n, fb) => {
  if (typeof window === 'undefined') return fb;
  return getComputedStyle(document.documentElement).getPropertyValue(n).trim() || fb;
};
const C = {
  primary:      cv('--color-primary',      '#7C3338'),
  primaryLight: cv('--color-primary-light','rgba(124,51,56,0.10)'),
  success:      cv('--color-success',      '#4E8A6E'),
  successLight: cv('--color-success-light','rgba(78,138,110,0.10)'),
  info:         cv('--color-info',         '#4A7FA0'),
  infoLight:    cv('--color-info-light',   'rgba(74,127,160,0.10)'),
  accent:       cv('--color-accent',       '#A07830'),
  warning:      cv('--color-warning',      '#B07030'),
  border:       cv('--border-color-subtle','#EDE9E2'),
  card:         cv('--bg-card',            '#FFFFFF'),
};

/* Shared chart base options */
const baseBar = (horiz = false) => ({
  indexAxis: horiz ? 'y' : 'x',
  responsive: true,
  maintainAspectRatio: false,
  interaction: { mode: 'index', intersect: false },
  plugins: {
    legend: { position: 'top', labels: { font: { size: 11, family: 'Inter' }, boxWidth: 10, padding: 12 } },
    tooltip: { cornerRadius: 6, padding: 10, bodyFont: { size: 11 }, titleFont: { size: 11, weight: 'bold' } },
  },
  scales: {
    x: {
      grid: { display: horiz, color: C.border },
      ticks: { font: { size: 10, family: 'Inter' }, maxRotation: 30 },
      ...(horiz ? { beginAtZero: true } : {}),
    },
    y: {
      grid: { display: !horiz, color: C.border },
      ticks: { font: { size: 10, family: 'Inter' } },
      ...(!horiz ? { beginAtZero: true } : {}),
    },
  },
});

const LINE_OPTS = {
  responsive: true,
  maintainAspectRatio: false,
  interaction: { mode: 'index', intersect: false },
  plugins: {
    legend: { position: 'top', labels: { font: { size: 11, family: 'Inter' }, boxWidth: 10, padding: 12 } },
    tooltip: { cornerRadius: 6, padding: 10, bodyFont: { size: 11 }, titleFont: { size: 11, weight: 'bold' } },
  },
  scales: {
    x: { grid: { display: false }, ticks: { font: { size: 10, family: 'Inter' } } },
    y: { beginAtZero: true, ticks: { font: { size: 10, family: 'Inter' } }, grid: { color: C.border } },
  },
};

const DONUT_OPTS = {
  responsive: true,
  maintainAspectRatio: false,
  cutout: '60%',
  plugins: {
    legend: { position: 'bottom', labels: { font: { size: 11, family: 'Inter' }, boxWidth: 12, padding: 14 } },
    tooltip: { cornerRadius: 6, padding: 10, bodyFont: { size: 11 }, titleFont: { size: 11, weight: 'bold' } },
  },
};

const PALETTE = [C.info, C.success, C.primary, C.accent, C.warning, '#7C6DAB', '#C45E7A'];

/* ─────────────────── sub-components ─────────────────── */

function KpiCard({ label, value, icon, accentColor, loading }) {
  return (
    <div style={{
      background: 'var(--bg-card)',
      border: '1px solid var(--border-color)',
      borderRadius: 14,
      padding: '18px 20px',
      display: 'flex',
      flexDirection: 'column',
      gap: 12,
      boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
      position: 'relative',
      overflow: 'hidden',
      transition: 'box-shadow 0.2s, transform 0.2s',
    }}
    onMouseEnter={e => { e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.10)'; e.currentTarget.style.transform = 'translateY(-1px)'; }}
    onMouseLeave={e => { e.currentTarget.style.boxShadow = '0 1px 3px rgba(0,0,0,0.06)'; e.currentTarget.style.transform = 'translateY(0)'; }}
    >
      {/* Accent stripe */}
      <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: 3, background: accentColor }} />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{label}</span>
        <div style={{ width: 34, height: 34, borderRadius: 9, background: `${accentColor}18`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <i className={icon} style={{ color: accentColor, fontSize: '0.875rem' }} />
        </div>
      </div>
      {/* Long values (₱205,500) step down a size rather than wrapping onto two lines. */}
      <div style={{ fontFamily: 'var(--font-heading)', fontSize: String(value ?? '').length > 7 ? '1.375rem' : '1.625rem', fontWeight: 800, color: 'var(--text-primary)', lineHeight: 1, whiteSpace: 'nowrap' }}>
        {loading ? <span style={{ display: 'inline-block', width: 80, height: 28, borderRadius: 6, background: 'var(--border-color-subtle)', animation: 'pulse 1.4s ease infinite' }} /> : value}
      </div>
    </div>
  );
}

function SectionHeader({ id, title, subtitle, icon }) {
  return (
    <div id={id} className="report-avoid-break" style={{ display: 'flex', alignItems: 'flex-start', gap: 14, margin: '40px 0 20px', scrollMarginTop: 80 }}>
      <div style={{
        width: 40, height: 40, borderRadius: 10,
        background: 'var(--color-primary-light)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
      }}>
        <i className={icon} style={{ color: 'var(--color-primary)', fontSize: '1rem' }} />
      </div>
      <div>
        <h2 style={{ fontFamily: 'var(--font-heading)', fontSize: '1.0625rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 2px' }}>{title}</h2>
        {subtitle && <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: 0 }}>{subtitle}</p>}
      </div>
      <div style={{ flex: 1, height: 1, background: 'var(--border-color)', alignSelf: 'center', marginLeft: 8 }} />
    </div>
  );
}

function ChartCard({ title, subtitle, children, style = {} }) {
  return (
    <div className="report-avoid-break" style={{
      background: 'var(--bg-card)',
      border: '1px solid var(--border-color)',
      borderRadius: 14,
      overflow: 'hidden',
      boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
      display: 'flex',
      flexDirection: 'column',
      ...style,
    }}>
      <div style={{ padding: '18px 20px 14px', borderBottom: '1px solid var(--border-color-subtle)' }}>
        <h3 style={{ fontFamily: 'var(--font-heading)', fontSize: '0.9375rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 2px' }}>{title}</h3>
        {subtitle && <p style={{ fontSize: '0.72rem', color: 'var(--text-muted)', margin: 0 }}>{subtitle}</p>}
      </div>
      <div style={{ flex: 1, padding: '16px 20px 20px' }}>
        {children}
      </div>
    </div>
  );
}

function DataTable({ columns, rows, loading, emptyText = 'No data.' }) {
  return (
    <div style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
        <thead>
          <tr>
            {columns.map(c => (
              <th key={c.key} style={{
                padding: '9px 14px',
                textAlign: 'left',
                fontSize: '0.6875rem',
                fontWeight: 600,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: 'var(--text-muted)',
                background: 'var(--bg-body)',
                borderBottom: '1px solid var(--border-color)',
                whiteSpace: 'nowrap',
                ...(c.headerStyle || {}),
              }}>
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {loading
            ? Array.from({ length: 3 }).map((_, i) => (
              <tr key={i}>
                {columns.map(c => (
                  <td key={c.key} style={{ padding: '10px 14px', borderBottom: '1px solid var(--border-color-subtle)' }}>
                    <span style={{ display: 'block', height: 14, borderRadius: 4, background: 'var(--border-color-subtle)', animation: 'pulse 1.4s ease infinite', width: '70%' }} />
                  </td>
                ))}
              </tr>
            ))
            : rows.length === 0
              ? <tr><td colSpan={columns.length} style={{ padding: '28px 14px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8125rem' }}>{emptyText}</td></tr>
              : rows.map((row, i) => (
                <tr key={i}
                  style={{ transition: 'background 0.15s' }}
                  onMouseEnter={e => e.currentTarget.style.background = 'var(--bg-body)'}
                  onMouseLeave={e => e.currentTarget.style.background = ''}
                >
                  {columns.map(c => (
                    <td key={c.key} style={{ padding: '10px 14px', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-color-subtle)', ...(c.cellStyle || {}) }}>
                      {c.render ? c.render(row, i) : (row[c.key] ?? '—')}
                    </td>
                  ))}
                </tr>
              ))}
        </tbody>
      </table>
    </div>
  );
}

function RateBar({ value, color }) {
  const pct = Math.min(100, Math.max(0, Number(value) || 0));
  const barColor = color || (pct >= 50 ? 'var(--color-success)' : pct >= 25 ? 'var(--color-accent)' : 'var(--color-primary)');
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 100 }}>
      <div style={{ flex: 1, height: 6, background: 'var(--border-color-subtle)', borderRadius: 99, overflow: 'hidden' }}>
        <div style={{
          width: `${pct}%`, height: '100%',
          background: pct > 0 ? barColor : 'transparent',
          borderRadius: 99,
          transition: 'width 0.6s ease',
        }} />
      </div>
      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, minWidth: 34, textAlign: 'right' }}>{pct}%</span>
    </div>
  );
}

function Badge({ label, color = 'var(--color-info)', bg = 'var(--color-info-light)' }) {
  return (
    <span style={{
      display: 'inline-block',
      padding: '2px 8px',
      fontSize: '0.6875rem',
      fontWeight: 600,
      borderRadius: 99,
      background: bg,
      color,
      whiteSpace: 'nowrap',
    }}>{label}</span>
  );
}

/** A small ranked list of stage → count, used for the outcomes breakdowns. */
function StageBreakdownList({ rows, labels, color, emptyText }) {
  if (!rows || rows.length === 0) {
    return <p style={{ fontSize: '0.8125rem', color: 'var(--text-muted)', margin: 0 }}>{emptyText}</p>;
  }
  const max = Math.max(...rows.map(r => Number(r.count) || 0), 1);
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {rows.map(r => (
        <div key={r.stage} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', minWidth: 110, flexShrink: 0 }}>
            {labels[r.stage] || r.stage}
          </span>
          <div style={{ flex: 1, height: 8, background: 'var(--border-color-subtle)', borderRadius: 99, overflow: 'hidden' }}>
            <div style={{
              width: `${(Number(r.count) / max) * 100}%`, height: '100%',
              background: color, borderRadius: 99, transition: 'width 0.6s ease',
            }} />
          </div>
          <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: 'var(--text-primary)', minWidth: 20, textAlign: 'right' }}>
            {r.count}
          </span>
        </div>
      ))}
    </div>
  );
}

function SpinnerBox({ h = 240 }) {
  return (
    <div style={{ height: h, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="spinner" />
    </div>
  );
}

function EmptyChart({ h = 240, text }) {
  return (
    <div style={{ height: h, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
      <i className="fas fa-chart-bar" style={{ fontSize: '2rem', color: 'var(--border-color)' }} />
      <p style={{ color: 'var(--text-muted)', fontSize: '0.8125rem', margin: 0 }}>{text}</p>
    </div>
  );
}

function MidYearPublishersCard({
  pubStats,
  loading,
  track,
  dateFrom,
  dateTo,
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [expandedId, setExpandedId] = useState(null);

  // Server already filtered the list by track/quarter/dateFrom/dateTo.
  // We only apply local search + status tab here.
  const rawList = pubStats?.midYearPublishers || [];

  const filtered = useMemo(() => {
    return rawList.map(f => {
      const pubs = f.publications || [];

      const vCount = pubs.filter(p => p.verification_status === 'verified').length;
      const pCount = pubs.filter(p => p.verification_status !== 'verified').length;

      if (statusFilter === 'verified' && vCount === 0) return null;
      if (statusFilter === 'for_verification' && pCount === 0) return null;

      if (search.trim()) {
        const q = search.toLowerCase();
        const matchName = f.name?.toLowerCase().includes(q);
        const matchDept = f.department?.toLowerCase().includes(q) || f.campus?.toLowerCase().includes(q);
        const matchPaper = pubs.some(p =>
          p.title?.toLowerCase().includes(q) ||
          p.journal_name?.toLowerCase().includes(q) ||
          p.publisher?.toLowerCase().includes(q)
        );
        if (!matchName && !matchDept && !matchPaper) return null;
      }

      return {
        ...f,
        publications: pubs,
        publication_count: pubs.length,
        verified_count: vCount,
        pending_count: pCount,
      };
    }).filter(Boolean);
  }, [rawList, statusFilter, search]);

  const summaryTotalPubs = useMemo(() => {
    return filtered.reduce((acc, f) => acc + f.publication_count, 0);
  }, [filtered]);

  const summaryVerified = useMemo(() => {
    return filtered.reduce((acc, f) => acc + f.verified_count, 0);
  }, [filtered]);

  const summaryPending = useMemo(() => {
    return filtered.reduce((acc, f) => acc + f.pending_count, 0);
  }, [filtered]);

  const toggleExpand = (id) => {
    setExpandedId(prev => (prev === id ? null : id));
  };

  const periodLabel = dateFrom && dateTo ? `${dateFrom} to ${dateTo}` : null;

  return (
    <ChartCard
      title="Faculty Publication Output"
      subtitle={periodLabel ? `Publications from ${periodLabel}` : 'All publications — use date filters above to narrow the range'}
      style={{ marginBottom: 16 }}
    >
      {/* Local controls: search + status tabs only. Track/Quarter/Date are in the top FilterBar. */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-3)',
        flexWrap: 'wrap',
        marginBottom: 16,
        paddingBottom: 14,
        borderBottom: '1px solid var(--border-color-subtle)',
      }}>
        {/* Search */}
        <div style={{ position: 'relative', minWidth: 200, flex: 1, maxWidth: 320 }}>
          <i className="fas fa-search" style={{
            position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)',
            color: 'var(--text-muted)', fontSize: '0.75rem',
          }} />
          <input
            type="text"
            placeholder="Search faculty or paper..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{
              padding: '6px 24px 6px 28px', fontSize: '0.8rem',
              border: '1px solid var(--border-color)', borderRadius: 6,
              background: 'var(--bg-body)', width: '100%',
            }}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              style={{
                position: 'absolute', right: 7, top: '50%', transform: 'translateY(-50%)',
                background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)',
              }}
            >
              <i className="fas fa-times" style={{ fontSize: '0.7rem' }} />
            </button>
          )}
        </div>

        {/* Status Filter Tabs */}
        <div style={{ display: 'flex', gap: 4, marginLeft: 'auto' }}>
          {[
            { id: 'all', label: `All (${filtered.length})` },
            { id: 'verified', label: `Verified (${summaryVerified})` },
            { id: 'for_verification', label: `Pending (${summaryPending})` },
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              style={{
                padding: '4px 10px', fontSize: '0.72rem', fontWeight: 600, borderRadius: 20,
                border: statusFilter === tab.id ? '1px solid var(--color-primary)' : '1px solid var(--border-color)',
                background: statusFilter === tab.id ? 'var(--color-primary)' : 'transparent',
                color: statusFilter === tab.id ? '#fff' : 'var(--text-secondary)',
                cursor: 'pointer',
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>



      {/* Table */}
      {loading ? (
        <SpinnerBox h={180} />
      ) : filtered.length === 0 ? (
        <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.8125rem' }}>
          No faculty publications recorded{periodLabel ? ` for ${periodLabel}` : ''}.
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8125rem' }}>
            <thead>
              <tr>
                <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: '0.6875rem', fontWeight: 600, textTransform: 'uppercase', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-color)', width: 36 }}>#</th>
                <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: '0.6875rem', fontWeight: 600, textTransform: 'uppercase', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-color)' }}>Faculty Member</th>
                <th style={{ padding: '9px 12px', textAlign: 'left', fontSize: '0.6875rem', fontWeight: 600, textTransform: 'uppercase', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-color)' }}>Department &amp; Campus</th>
                <th style={{ padding: '9px 12px', textAlign: 'center', fontSize: '0.6875rem', fontWeight: 600, textTransform: 'uppercase', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-color)', width: 100 }}>Output</th>
                <th style={{ padding: '9px 12px', textAlign: 'center', fontSize: '0.6875rem', fontWeight: 600, textTransform: 'uppercase', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-color)', width: 120 }}>Status</th>
                <th style={{ padding: '9px 12px', textAlign: 'center', fontSize: '0.6875rem', fontWeight: 600, textTransform: 'uppercase', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-color)', width: 80 }}>Details</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((f, i) => {
                const isExpanded = expandedId === f.instructor_id;
                return (
                  <React.Fragment key={f.instructor_id}>
                    {/* Faculty row */}
                    <tr
                      style={{
                        background: isExpanded ? 'var(--color-primary-light)' : i % 2 === 0 ? 'transparent' : 'var(--bg-body)',
                        transition: 'background 0.15s',
                        cursor: 'pointer',
                      }}
                      onClick={() => toggleExpand(f.instructor_id)}
                    >
                      <td style={{ padding: '10px 12px', color: 'var(--text-muted)', fontWeight: 700, borderBottom: '1px solid var(--border-color-subtle)', verticalAlign: 'middle' }}>
                        {i + 1}
                      </td>
                      <td style={{ padding: '10px 12px', borderBottom: '1px solid var(--border-color-subtle)', verticalAlign: 'middle' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          {f.photo ? (
                            <img src={`/uploads/photos/${f.photo}`} alt={f.name}
                              style={{ width: 32, height: 32, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }} />
                          ) : (
                            <div style={{
                              width: 32, height: 32, borderRadius: '50%', flexShrink: 0,
                              background: avatarColor(f.name), color: '#fff',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontSize: '0.7rem', fontWeight: 700,
                            }}>
                              {getInitials(f.first_name, f.last_name)}
                            </div>
                          )}
                          <div>
                            <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{f.name}</div>
                            {f.academic_rank && <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 400 }}>{f.academic_rank}</div>}
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-color-subtle)', verticalAlign: 'middle' }}>
                        <div>{f.department || '—'}</div>
                        {f.campus && <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{f.campus}</div>}
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'center', borderBottom: '1px solid var(--border-color-subtle)', verticalAlign: 'middle' }}>
                        <span style={{
                          display: 'inline-flex', alignItems: 'center', gap: 5,
                          fontWeight: 700, color: 'var(--color-primary)', fontSize: '0.875rem',
                          background: 'var(--color-primary-light)', padding: '2px 8px', borderRadius: 6,
                        }}>
                          <i className="fas fa-file-alt" style={{ fontSize: '0.75rem' }} /> {f.publication_count}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'center', borderBottom: '1px solid var(--border-color-subtle)', verticalAlign: 'middle' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, alignItems: 'center' }}>
                          {f.verified_count > 0 && (
                            <span style={{ fontSize: '0.7rem', color: 'var(--color-success)', fontWeight: 600 }}>
                              <i className="fas fa-check" /> {f.verified_count} verified
                            </span>
                          )}
                          {f.pending_count > 0 && (
                            <span style={{ fontSize: '0.7rem', color: 'var(--color-warning)', fontWeight: 600 }}>
                              <i className="fas fa-clock" /> {f.pending_count} pending
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '10px 12px', textAlign: 'center', borderBottom: '1px solid var(--border-color-subtle)', verticalAlign: 'middle' }}>
                        <button
                          type="button"
                          className="btn btn--ghost btn--sm"
                          style={{ fontSize: '0.72rem', padding: '3px 8px', gap: 4 }}
                          onClick={(e) => { e.stopPropagation(); toggleExpand(f.instructor_id); }}
                        >
                          {isExpanded ? 'Hide' : 'View'} <i className={`fas fa-chevron-${isExpanded ? 'up' : 'down'}`} style={{ fontSize: '0.65rem' }} />
                        </button>
                      </td>
                    </tr>

                    {/* Expanded publications sub-table */}
                    {isExpanded && (
                      <tr>
                        <td colSpan={6} style={{ padding: '0 0 4px 0', background: 'var(--bg-body)', borderBottom: '2px solid var(--color-primary)' }}>
                          <div style={{ padding: '12px 16px 14px 52px' }}>
                            <div style={{ fontSize: '0.7rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 10 }}>
                              <i className="fas fa-books" style={{ marginRight: 5 }} />
                              Publications{periodLabel ? ` · ${periodLabel}` : ''} — {f.publication_count} {f.publication_count === 1 ? 'record' : 'records'}
                            </div>
                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                              <thead>
                                <tr>
                                  <th style={{ padding: '6px 10px', textAlign: 'left', fontSize: '0.65rem', fontWeight: 600, textTransform: 'uppercase', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-color)' }}>Title</th>
                                  <th style={{ padding: '6px 10px', textAlign: 'left', fontSize: '0.65rem', fontWeight: 600, textTransform: 'uppercase', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-color)', width: 160 }}>Journal / Publisher</th>
                                  <th style={{ padding: '6px 10px', textAlign: 'center', fontSize: '0.65rem', fontWeight: 600, textTransform: 'uppercase', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-color)', width: 110 }}>Date</th>
                                  <th style={{ padding: '6px 10px', textAlign: 'center', fontSize: '0.65rem', fontWeight: 600, textTransform: 'uppercase', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-color)', width: 110 }}>Index</th>
                                  <th style={{ padding: '6px 10px', textAlign: 'center', fontSize: '0.65rem', fontWeight: 600, textTransform: 'uppercase', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-color)', width: 110 }}>Status</th>
                                </tr>
                              </thead>
                              <tbody>
                                {f.publications.map((p, pi) => {
                                  const types = parseIndexTypes(p.index_type);
                                  const isVerified = p.verification_status === 'verified';
                                  return (
                                    <tr key={p.id} style={{ background: pi % 2 === 0 ? 'transparent' : 'var(--bg-card)' }}>
                                      <td style={{ padding: '8px 10px', color: 'var(--text-primary)', fontWeight: 500, borderBottom: '1px solid var(--border-color-subtle)', verticalAlign: 'top' }}>
                                        {p.url ? (
                                          <a href={p.url} target="_blank" rel="noreferrer" style={{ color: 'var(--color-primary)', textDecoration: 'none', fontWeight: 600 }}>
                                            {p.title} <i className="fas fa-external-link-alt" style={{ fontSize: '0.6rem' }} />
                                          </a>
                                        ) : p.title}
                                      </td>
                                      <td style={{ padding: '8px 10px', color: 'var(--text-secondary)', borderBottom: '1px solid var(--border-color-subtle)', verticalAlign: 'top', fontSize: '0.75rem' }}>
                                        {p.journal_name || '—'}
                                        {p.publisher && <div style={{ color: 'var(--text-muted)', marginTop: 2 }}>{p.publisher}</div>}
                                      </td>
                                      <td style={{ padding: '8px 10px', textAlign: 'center', color: 'var(--text-muted)', borderBottom: '1px solid var(--border-color-subtle)', verticalAlign: 'top', fontSize: '0.75rem' }}>
                                        {p.publication_date
                                          ? new Date(p.publication_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                                          : p.publication_year || '—'}
                                      </td>
                                      <td style={{ padding: '8px 10px', textAlign: 'center', borderBottom: '1px solid var(--border-color-subtle)', verticalAlign: 'top' }}>
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3, justifyContent: 'center' }}>
                                          {types.length > 0 ? types.map(t => {
                                            const c = PUBLICATION_INDEX_COLORS[t] || PUBLICATION_INDEX_COLORS.non_indexed;
                                            return (
                                              <span key={t} style={{ fontSize: '0.65rem', padding: '1px 5px', borderRadius: 4, background: c.bg, color: c.color, fontWeight: 600 }}>
                                                {PUBLICATION_INDEX_TYPES[t] || t}
                                              </span>
                                            );
                                          }) : <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>—</span>}
                                        </div>
                                      </td>
                                      <td style={{ padding: '8px 10px', textAlign: 'center', borderBottom: '1px solid var(--border-color-subtle)', verticalAlign: 'top' }}>
                                        <span style={{
                                          fontSize: '0.68rem', fontWeight: 600, padding: '2px 7px', borderRadius: 999,
                                          background: isVerified ? 'var(--color-success-light)' : 'var(--color-warning-light)',
                                          color: isVerified ? 'var(--color-success)' : 'var(--color-warning)',
                                          whiteSpace: 'nowrap',
                                        }}>
                                          <i className={`fas ${isVerified ? 'fa-check' : 'fa-hourglass-half'}`} style={{ marginRight: 3 }} />
                                          {isVerified ? 'Verified' : 'Pending'}
                                        </span>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </ChartCard>
  );
}

/* ─────────────────── main component ─────────────────── */
const RANK_ORDER = [
  'Professor II', 'Professor I',
  'Associate Professor II', 'Associate Professor I',
  'Assistant Professor III', 'Assistant Professor II', 'Assistant Professor I',
  'Instructor III', 'Instructor II', 'Instructor I',
];

const REPORT_FILTER_FIELDS = {
  section: 'value',
  track: 'value',
  quarter: 'value',
  date_from: 'text',
  date_to: 'text',
  year: 'value',
  department: 'value',
  campus: 'value',
  stage: 'value',
};

const REPORT_STAGES = [
  'draft', 'submitted', 'research_hearing', 'in_house_review', 'review_completed',
  'revision', 'deferred', 'approved', 'ongoing', 'suspended', 'completed', 'terminated', 'rejected',
];

const REPORT_SECTIONS = [
  { id: 'sec-overview', label: 'Overview' },
  { id: 'sec-colleges', label: 'Colleges' },
  { id: 'sec-campuses', label: 'Campuses' },
  { id: 'sec-ranks', label: 'Academic Ranks' },
  { id: 'sec-publications', label: 'Publications' },
  { id: 'sec-stalled', label: 'Stalled' },
  { id: 'sec-outcomes', label: 'Outcomes' },
  { id: 'sec-funding', label: 'Funding' },
];

export default function Reports() {
  const currentYear = new Date().getFullYear();
  // Campuses and schools are admin-managed data (System Configuration).
  const { campusNames } = useOrgUnits();
  /* ── filters (kept in the URL, like the other list pages) ── */
  const filters = useFilters(REPORT_FILTER_FIELDS);
  const {
    section,
    year,
    department,
    stage,
    campus,
    track: rawTrack,
    quarter: rawQuarter,
    date_from: rawDateFrom,
    date_to: rawDateTo,
  } = filters.values;

  const track = rawTrack || 'all';
  const quarter = rawQuarter || 'all';
  const dateFrom = rawDateFrom || '';
  const dateTo = rawDateTo || '';

  // Which report section to show; unset stacks every section.
  const showSection = id => !section || section === id;

  const handleQuarterChange = (q) => {
    const yr = year && year !== 'all' ? year : currentYear;
    if (q === 'all') {
      // Let the server use its own default (Jan–Jun); clear explicit dates.
      filters.setMany({ quarter: q, date_from: '', date_to: '' });
      return;
    }
    let from, to;
    if (q === '1') { from = `${yr}-01-01`; to = `${yr}-03-31`; }
    else if (q === '2') { from = `${yr}-04-01`; to = `${yr}-06-30`; }
    else if (q === '3') { from = `${yr}-07-01`; to = `${yr}-09-30`; }
    else if (q === '4') { from = `${yr}-10-01`; to = `${yr}-12-31`; }
    else { from = `${yr}-01-01`; to = `${yr}-06-30`; }
    filters.setMany({ quarter: q, date_from: from, date_to: to });
  };

  const handleYearChange = (y) => {
    const yr = y && y !== 'all' ? y : currentYear;
    const q = quarter || 'all';
    if (q === 'all') {
      // Let the server use its own default (Jan–Jun); clear explicit dates.
      filters.setMany({ year: y, date_from: '', date_to: '' });
      return;
    }
    let from, to;
    if (q === '1') { from = `${yr}-01-01`; to = `${yr}-03-31`; }
    else if (q === '2') { from = `${yr}-04-01`; to = `${yr}-06-30`; }
    else if (q === '3') { from = `${yr}-07-01`; to = `${yr}-09-30`; }
    else if (q === '4') { from = `${yr}-10-01`; to = `${yr}-12-31`; }
    else { from = `${yr}-01-01`; to = `${yr}-06-30`; }
    filters.setMany({ year: y, date_from: from, date_to: to });
  };


  /* ── data ── */
  const [stats, setStats]           = useState(null);
  const [depts, setDepts]           = useState([]);
  const [trend, setTrend]           = useState([]);
  const [budgetD, setBudgetD]       = useState(null);
  const [turnaround, setTurnaround] = useState(null);
  const [campusRows, setCampusRows] = useState([]);
  const [rankRows, setRankRows]     = useState([]);
  const [collegeRows, setCollegeRows] = useState([]);
  const [pubStats, setPubStats]     = useState(null);
  const [outcomes, setOutcomes]     = useState(null);
  const [fundingSourceRows, setFundingSourceRows] = useState([]);

  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState('');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingExcel, setExportingExcel] = useState(false);
  const fetchAll = useCallback(() => {
    setLoading(true); setError('');
    const q = new URLSearchParams();
    if (year && year !== 'all')             q.set('year', year);
    if (department && department !== 'all') q.set('department', department);
    if (stage && stage !== 'all')           q.set('stage', stage);
    if (campus && campus !== 'all')         q.set('campus', campus);
    if (track && track !== 'all')           q.set('track', track);
    if (quarter && quarter !== 'all')       q.set('quarter', quarter);
    if (dateFrom)                           q.set('date_from', dateFrom);
    if (dateTo)                             q.set('date_to', dateTo);
    const p = Object.fromEntries(q);

    Promise.all([
      reportsApi.stats(p),
      reportsApi.byDepartment(p),
      reportsApi.monthlyTrend(year ? { year } : {}),
      reportsApi.budgetDistribution(),
      reportsApi.turnaround(p),
      reportsApi.byCampus(p),
      reportsApi.byRank(p),
      reportsApi.byCollege(p),
      reportsApi.publicationStats(p),
      reportsApi.outcomesMonitoring(),
      reportsApi.byFundingSource(),
    ]).then(([s, d, t, b, ta, camp, rank, col, pub, outc, fund]) => {
      setStats(s.data);
      setDepts(d.data);
      setTrend(t.data);
      setBudgetD(b.data);
      setTurnaround(ta.data);
      setCampusRows(camp.data);
      setRankRows(rank.data);
      setCollegeRows(col.data);
      setPubStats(pub.data);
      setOutcomes(outc.data);
      setFundingSourceRows(fund.data);
    }).catch(e => setError(e.response?.data?.error || 'Failed to load reports.'))
      .finally(() => setLoading(false));
  }, [year, department, stage, campus, track, quarter, dateFrom, dateTo]);

  useEffect(() => { fetchAll(); }, [fetchAll]);
  useEffect(() => { document.title = 'Reports & Analytics | EVSU RMEIMS'; }, []);

  const proposals   = stats?.proposals  || {};
  const years       = stats?.years      || [];
  const departments = stats?.departments || [];

  const filterFields = [
    // ── Primary row (always visible) ────────────────────────────────────────
    { key: 'section', type: 'select', label: 'Section', allLabel: 'All Sections', options: REPORT_SECTIONS.map(s => ({ value: s.id, label: s.label })) },
    {
      key: 'track',
      type: 'custom',
      label: 'Pathway',
      render: () => (
        <ResearchTrackDropdown
          value={track}
          onChange={val => filters.set('track', val)}
        />
      ),
    },
    {
      key: 'quarter_year',
      type: 'custom',
      label: 'Quarter / Year',
      render: () => (
        <QuarterYearFilter
          year={year}
          onYearChange={handleYearChange}
          quarter={quarter}
          onQuarterChange={handleQuarterChange}
        />
      ),
    },
    {
      key: 'date_range',
      type: 'custom',
      label: 'Date Range',
      render: () => (
        <DateRangeFilter
          from={dateFrom}
          to={dateTo}
          onFromChange={val => filters.set('date_from', val)}
          onToChange={val => filters.set('date_to', val)}
          label="Date"
        />
      ),
    },
    // ── Secondary row (behind "More filters") ───────────────────────────────
    { key: 'department', type: 'select', label: 'Department', allLabel: 'All Departments', options: departments.map(d => ({ value: d })) },
    { key: 'campus',     type: 'select', label: 'Campus',     allLabel: 'All Campuses',     options: campusNames.map(c => ({ value: c })) },
    { key: 'stage',      type: 'select', label: 'Stage',      allLabel: 'All Stages',       options: REPORT_STAGES.map(s => ({ value: s, label: STAGE_LABELS[s] || s })) },
  ];

  /* ── export handlers ── */
  const handleExportExcel = async () => {
    setExportingExcel(true);
    try {
      const q = new URLSearchParams();
      if (year)       q.set('year', year);
      if (department) q.set('department', department);
      if (stage)      q.set('stage', stage);
      if (campus)     q.set('campus', campus);
      const res = await reportsApi.exportExcelBlob(Object.fromEntries(q));
      saveBlobResponse(res, `evsu-proposals-report-${todayStamp()}.xlsx`);
    } catch {
      setError('Could not export Excel spreadsheet. Please try again.');
    } finally {
      setExportingExcel(false);
    }
  };

  /**
   * Builds the PDF one page block at a time — a section heading, a KPI row, a
   * row of charts, a table — so a block is never split across pages or pulled
   * out of line with its neighbours. Headings stay with the block after them.
   */
  const handleExportPdf = async () => {
    setExportingPdf(true);
    // Let the letterhead and the fixed export width render, and the charts resize to it.
    await new Promise(r => setTimeout(r, 700));
    try {
      const [{ default: html2canvas }, { jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
      const content = document.getElementById('reports-content');
      const blocks = Array.from(content.children)
        .filter(el => !el.hasAttribute('data-html2canvas-ignore') && el.offsetHeight > 0);

      const pdf = new jsPDF({ unit: 'in', format: 'a4', orientation: 'landscape' });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const MARGIN = 0.4;
      const TOP = MARGIN;
      const BOTTOM = pageH - 0.6;           // footer lives below this line
      const usableW = pageW - MARGIN * 2;
      const usableH = BOTTOM - TOP;
      const GAP = 0.14;
      const inPerPx = usableW / blocks[0].offsetWidth;

      const shots = [];
      for (const el of blocks) {
        const canvas = await html2canvas(el, { scale: 2, useCORS: true, backgroundColor: '#FFFFFF', logging: false });
        shots.push({
          canvas,
          w: el.offsetWidth * inPerPx,
          h: el.offsetHeight * inPerPx,
          isHeading: el.id?.startsWith('sec-'),
        });
      }

      let y = TOP;
      shots.forEach((shot, i) => {
        const next = shots[i + 1];
        const atTop = y === TOP;
        const gapBefore = atTop ? 0 : (shot.isHeading ? GAP * 2.5 : GAP);
        // A heading needs room for itself plus the start of what it introduces.
        const needed = shot.isHeading && next ? shot.h + Math.min(next.h, usableH / 2) : Math.min(shot.h, usableH);
        if (!atTop && y + gapBefore + needed > BOTTOM) {
          pdf.addPage();
          y = TOP;
        } else {
          y += gapBefore;
        }

        if (shot.h <= usableH) {
          pdf.addImage(shot.canvas, 'JPEG', MARGIN, y, shot.w, shot.h, undefined, 'FAST');
          y += shot.h;
          return;
        }

        // Taller than a page (a long table): slice it across pages.
        const pxPerIn = shot.canvas.height / shot.h;
        let offsetIn = 0;
        while (offsetIn < shot.h) {
          const sliceIn = Math.min(usableH - (y - TOP), shot.h - offsetIn);
          const slice = document.createElement('canvas');
          slice.width = shot.canvas.width;
          slice.height = Math.round(sliceIn * pxPerIn);
          slice.getContext('2d').drawImage(shot.canvas, 0, -Math.round(offsetIn * pxPerIn));
          pdf.addImage(slice, 'JPEG', MARGIN, y, shot.w, sliceIn, undefined, 'FAST');
          offsetIn += sliceIn;
          y += sliceIn;
          if (offsetIn < shot.h) { pdf.addPage(); y = TOP; }
        }
      });

      const generated = new Date().toLocaleString('en-PH', { dateStyle: 'long', timeStyle: 'short' });
      const pages = pdf.internal.getNumberOfPages();
      for (let i = 1; i <= pages; i++) {
        pdf.setPage(i);
        pdf.setDrawColor(124, 51, 56);
        pdf.setLineWidth(0.02);
        pdf.line(MARGIN, pageH - 0.45, pageW - MARGIN, pageH - 0.45);
        pdf.setFontSize(8);
        pdf.setTextColor(110);
        pdf.text('EVSU RMEIMS — Reports & Analytics', MARGIN, pageH - 0.27);
        pdf.text(`Generated ${generated}`, pageW / 2, pageH - 0.27, { align: 'center' });
        pdf.text(`Page ${i} of ${pages}`, pageW - MARGIN, pageH - 0.27, { align: 'right' });
      }
      pdf.save(`evsu-reports-${todayStamp()}.pdf`);
    } catch { setError('Could not export PDF. Please try again.'); }
    finally { setExportingPdf(false); }
  };

  /* ── chart datasets ── */
  const deptChartData = {
    labels: depts.map(d => {
      const n = d.department || '';
      return n.length > 16 ? n.slice(0, 15) + '…' : n;
    }),
    datasets: [
      { label: 'Total', data: depts.map(d => Number(d.total)), backgroundColor: `${C.info}CC`, borderRadius: 4 },
      { label: 'Completed', data: depts.map(d => Number(d.completed)), backgroundColor: `${C.success}CC`, borderRadius: 4 },
    ],
  };

  const trendLabels = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const trendData = {
    labels: trend.map((t, i) => t.label || trendLabels[(t.month || i + 1) - 1]),
    datasets: [{
      label: 'Submissions',
      data: trend.map(t => t.submissions),
      backgroundColor: C.primary,
      borderRadius: 4,
      maxBarThickness: 32,
    }],
  };

  const budgetData = {
    labels: ['Below ₱100k', '₱100k–200k', '₱200k–500k', 'Above ₱500k'],
    datasets: [{
      data: budgetD
        ? [budgetD.below_100k, budgetD.b100k_200k, budgetD.b200k_500k, budgetD.above_500k].map(Number)
        : [0, 0, 0, 0],
      backgroundColor: [C.warning, C.success, C.primary, C.accent],
      borderWidth: 3, borderColor: C.card, hoverOffset: 6,
    }],
  };

  const campusChartData = {
    labels: campusRows.map(r => r.campus),
    datasets: [
      { label: 'Total', data: campusRows.map(r => Number(r.total)), backgroundColor: `${C.info}CC`, borderRadius: 4 },
      { label: 'Completed', data: campusRows.map(r => Number(r.completed)), backgroundColor: `${C.success}CC`, borderRadius: 4 },
    ],
  };

  const collegeChartData = {
    labels: collegeRows.map(r => (r.college || '').replace('College of ', '')),
    datasets: [
      { label: 'Total', data: collegeRows.map(r => Number(r.total)), backgroundColor: `${C.primary}CC`, borderRadius: 4 },
      { label: 'Completed', data: collegeRows.map(r => Number(r.completed)), backgroundColor: `${C.success}CC`, borderRadius: 4 },
    ],
  };

  const sortedRankRows = [...rankRows].sort((a, b) => {
    const ai = RANK_ORDER.indexOf(a.rank), bi = RANK_ORDER.indexOf(b.rank);
    if (ai === -1 && bi === -1) return 0;
    if (ai === -1) return 1; if (bi === -1) return -1;
    return ai - bi;
  });
  const rankChartData = {
    labels: sortedRankRows.map(r => r.rank),
    datasets: [
      { label: 'Total', data: sortedRankRows.map(r => Number(r.total)), backgroundColor: `${C.accent}CC`, borderRadius: 4 },
      { label: 'Completed', data: sortedRankRows.map(r => Number(r.completed)), backgroundColor: `${C.success}CC`, borderRadius: 4 },
    ],
  };

  const pubIndexChart = pubStats?.byIndex?.length ? {
    labels: pubStats.byIndex.map(r => r.index_label),
    datasets: [{
      data: pubStats.byIndex.map(r => Number(r.count)),
      backgroundColor: PALETTE,
      borderWidth: 3, borderColor: C.card, hoverOffset: 6,
    }],
  } : null;

  const pubByRankSorted = [...(pubStats?.byRank || [])].sort((a, b) => {
    const ai = RANK_ORDER.indexOf(a.rank), bi = RANK_ORDER.indexOf(b.rank);
    if (ai === -1 && bi === -1) return 0;
    if (ai === -1) return 1; if (bi === -1) return -1;
    return ai - bi;
  });
  const pubByRankChartData = {
    labels: pubByRankSorted.map(r => r.rank),
    datasets: [{ label: 'Publications', data: pubByRankSorted.map(r => Number(r.count)), backgroundColor: `${C.accent}CC`, borderRadius: 4 }],
  };

  const pubByCampusRows = pubStats?.byCampus || [];
  const pubByCampusChartData = {
    labels: pubByCampusRows.map(r => r.campus),
    datasets: [{ label: 'Publications', data: pubByCampusRows.map(r => Number(r.count)), backgroundColor: `${C.info}CC`, borderRadius: 4 }],
  };

  const pubByCollegeRows = pubStats?.byCollege || [];
  const pubByCollegeChartData = {
    labels: pubByCollegeRows.map(r => (r.college || '').replace('College of ', '')),
    datasets: [{ label: 'Publications', data: pubByCollegeRows.map(r => Number(r.count)), backgroundColor: `${C.primary}CC`, borderRadius: 4 }],
  };

  const pubYearSorted = (pubStats?.byYear || []).slice().sort((a, b) => Number(a.year) - Number(b.year));
  const pubYearChart = {
    labels: pubYearSorted.map(r => String(r.year)),
    datasets: [{
      label: 'Publications',
      data: pubYearSorted.map(r => Number(r.count)),
      borderColor: C.primary,
      backgroundColor: C.primaryLight,
      fill: true, tension: 0.4,
      pointBackgroundColor: C.primary,
      pointRadius: 4, pointHoverRadius: 6,
    }],
  };

  return (
    <div
      id="reports-content"
      className={exportingPdf ? 'reports--pdf' : undefined}
      // A fixed width while exporting keeps the PDF layout the same on any screen.
      style={{ padding: 'var(--space-8)', ...(exportingPdf ? { width: 1180, maxWidth: 'none' } : {}) }}
    >

      {/* ── PDF letterhead (only rendered while exporting) ── */}
      {exportingPdf && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, paddingBottom: 14, marginBottom: 18, borderBottom: `3px solid ${C.primary}` }}>
          <img src="/evsu-logo.png" alt="" style={{ width: 60, height: 60, objectFit: 'contain' }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: '0.7rem', letterSpacing: '0.12em', fontWeight: 700, color: C.primary }}>EASTERN VISAYAS STATE UNIVERSITY</div>
            <div style={{ fontFamily: 'var(--font-heading)', fontSize: '1.3rem', fontWeight: 700, color: '#1f1f1f' }}>Research Reports &amp; Analytics</div>
            <div style={{ fontSize: '0.75rem', color: '#6b6b6b' }}>Research Monitoring and Evaluation Information Management System</div>
          </div>
          <div style={{ textAlign: 'right', fontSize: '0.72rem', color: '#6b6b6b', lineHeight: 1.6 }}>
            <div><strong>Generated:</strong> {new Date().toLocaleDateString('en-PH', { dateStyle: 'long' })}</div>
            <div><strong>Year:</strong> {year || 'All'} · <strong>Campus:</strong> {campus || 'All'}</div>
            <div><strong>Department:</strong> {department || 'All'} · <strong>Stage:</strong> {stage ? (STAGE_LABELS[stage] || stage) : 'All'}</div>
          </div>
        </div>
      )}

      {/* ── Page Header ── */}
      <div className="content__header" style={{ marginBottom: 'var(--space-5)' }} data-html2canvas-ignore="true">
        <div>
          <h1 className="content__title">Reports &amp; Analytics</h1>
          <p className="content__subtitle">
            Institutional research overview across departments, colleges, campuses, and academic ranks.
          </p>
        </div>
        <div className="content__actions">
          <button className="btn btn--ghost" onClick={handleExportPdf} disabled={exportingPdf}>
            {exportingPdf
              ? <><i className="fas fa-spinner fa-spin" /> Exporting…</>
              : <><i className="fas fa-file-pdf" /> Export PDF</>}
          </button>
          <button className="btn btn--primary" onClick={handleExportExcel} disabled={exportingExcel}>
            {exportingExcel
              ? <><i className="fas fa-spinner fa-spin" /> Exporting…</>
              : <><i className="fas fa-file-excel" /> Export Excel</>}
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert--danger" style={{ marginBottom: 20 }}>
          <i className="fas fa-triangle-exclamation" style={{ marginRight: 8 }} />{error}
        </div>
      )}

      {/* ── Filters ── */}
      <div data-html2canvas-ignore="true">
        <FilterBar fields={filterFields} filters={filters} primaryCount={4} />
      </div>

      {showSection('sec-overview') && (<>
      {/* ════════════════════════════════════════════════
          § 1 — PROPOSAL OVERVIEW
          ════════════════════════════════════════════════ */}
      <SectionHeader id="sec-overview" title="Proposal Overview" subtitle="Filtered by the selections above" icon="fas fa-file-alt" />

      {/* KPI row — 6 cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 14, marginBottom: 20 }}>
        {[
          { label: 'Total Proposals',   value: fmt(proposals.total, '', '', '0'),                 icon: 'fas fa-file-alt',       accentColor: C.info },
          { label: 'Approval Rate',     value: proposals.approval_rate != null ? `${proposals.approval_rate}%` : '—', icon: 'fas fa-percent', accentColor: C.success },
          { label: 'Avg. Budget',       value: fmtBudget(proposals.avg_budget),                   icon: 'fas fa-coins',          accentColor: C.accent },
          { label: 'Avg. Duration',     value: fmtDays(proposals.avg_duration_days),              icon: 'fas fa-calendar-check', accentColor: C.warning },
          { label: 'Avg. Review Time',  value: fmtDays(turnaround?.avg_review_days),              icon: 'fas fa-hourglass-half', accentColor: C.primary },
          { label: 'Avg. Completion',   value: fmtDays(turnaround?.avg_completion_days),          icon: 'fas fa-flag-checkered', accentColor: '#7C6DAB' },
        ].map(card => <KpiCard key={card.label} {...card} loading={loading} />)}
      </div>

      {/* Charts row 1: dept bar + monthly trend */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: 16, marginBottom: 16 }}>
        <ChartCard title="Proposals by Department" subtitle="Total vs completed per department">
          {loading
            ? <SpinnerBox />
            : depts.filter(d => Number(d.total) > 0).length === 0
              ? <EmptyChart text="No department data." />
              : <div style={{ height: 240 }}><Bar data={deptChartData} options={baseBar()} /></div>}
        </ChartCard>
        <ChartCard title="Monthly Submission Trend" subtitle={year ? `Year ${year}` : 'All years combined'}>
          {loading
            ? <SpinnerBox />
            : trend.length === 0
              ? <EmptyChart text="No submission data." />
              : <div style={{ height: 240 }}><Bar data={trendData} options={baseBar()} /></div>}
        </ChartCard>
      </div>

      {/* Charts row 2: budget donut + dept table */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: 16, marginBottom: 0 }}>
        <ChartCard title="Budget Distribution" subtitle="Proposals by budget range">
          {loading
            ? <SpinnerBox h={260} />
            : <div style={{ height: 260 }}><Doughnut data={budgetData} options={DONUT_OPTS} /></div>}
        </ChartCard>
        <ChartCard title="Department Summary" subtitle="All departments with submissions">
          <DataTable
            loading={loading}
            columns={[
              { key: 'department', label: 'Department', cellStyle: { fontWeight: 500, color: 'var(--text-primary)' } },
              { key: 'total', label: 'Total', headerStyle: { textAlign: 'right' }, cellStyle: { textAlign: 'right', fontWeight: 600 } },
              { key: 'completed', label: 'Done', headerStyle: { textAlign: 'right' },
                cellStyle: { textAlign: 'right', fontWeight: 600, color: C.success },
                render: r => Number(r.completed) > 0 ? <Badge label={r.completed} color={C.success} bg={`${C.success}18`} /> : '—' },
              { key: 'rate', label: 'Rate', render: r => <RateBar value={r.rate} /> },
              { key: 'total_budget', label: 'Budget', render: r => fmtBudget(r.total_budget) },
            ]}
            rows={depts.filter(d => Number(d.total) > 0)}
            emptyText="No department submissions yet."
          />
        </ChartCard>
      </div>

      </>)}

      {showSection('sec-colleges') && (<>
      {/* ════════════════════════════════════════════════
          § 2 — BY COLLEGE / SCHOOL
          ════════════════════════════════════════════════ */}
      <SectionHeader id="sec-colleges" title="Research Output by College / School" subtitle="Proposals linked via department → college" icon="fas fa-university" />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: 16, marginBottom: 16 }}>
        <ChartCard title="Submissions by College" subtitle="Total vs completed per college">
          {loading
            ? <SpinnerBox />
            : collegeRows.length === 0
              ? <EmptyChart text="No college data for the selected filters." />
              : <div style={{ height: 260 }}><Bar data={collegeChartData} options={baseBar()} /></div>}
        </ChartCard>
        <ChartCard title="Publications by College" subtitle="Published works per college (same year filter)">
          {loading
            ? <SpinnerBox />
            : pubByCollegeRows.length === 0
              ? <EmptyChart text="No publication data for the selected filters." />
              : <div style={{ height: 260 }}><Bar data={pubByCollegeChartData} options={baseBar()} /></div>}
        </ChartCard>
      </div>

      <ChartCard title="College Summary" subtitle="Department to college aggregated performance">
        <DataTable
          loading={loading}
          columns={[
            { key: 'college', label: 'College / School', cellStyle: { fontWeight: 500, color: 'var(--text-primary)' } },
            { key: 'total', label: 'Total', headerStyle: { textAlign: 'right' }, cellStyle: { textAlign: 'right', fontWeight: 600 } },
            { key: 'completed', label: 'Done', render: r => Number(r.completed) > 0 ? <Badge label={r.completed} color={C.success} bg={`${C.success}18`} /> : '—' },
            { key: 'pending', label: 'Pending', cellStyle: { color: 'var(--text-muted)' } },
            { key: 'completion_rate', label: 'Rate', render: r => <RateBar value={r.completion_rate} /> },
            { key: 'total_budget', label: 'Budget', render: r => fmtBudget(r.total_budget) },
          ]}
          rows={collegeRows.filter(r => Number(r.total) > 0)}
          emptyText="No college submissions yet."
        />
      </ChartCard>

      </>)}

      {showSection('sec-campuses') && (<>
      {/* ════════════════════════════════════════════════
          § 3 — BY CAMPUS
          ════════════════════════════════════════════════ */}
      <SectionHeader id="sec-campuses" title="Research Output by Campus" subtitle="Across all 6 EVSU campuses" icon="fas fa-map-marker-alt" />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: 16, marginBottom: 16 }}>
        <ChartCard title="Submissions by Campus" subtitle="Total vs completed per campus">
          {loading
            ? <SpinnerBox />
            : campusRows.length === 0
              ? <EmptyChart text="No campus data for the selected filters." />
              : <div style={{ height: 260 }}><Bar data={campusChartData} options={baseBar()} /></div>}
        </ChartCard>
        <ChartCard title="Publications by Campus" subtitle="Published works per campus (same year filter)">
          {loading
            ? <SpinnerBox />
            : pubByCampusRows.length === 0
              ? <EmptyChart text="No publication data for the selected filters." />
              : <div style={{ height: 260 }}><Bar data={pubByCampusChartData} options={baseBar()} /></div>}
        </ChartCard>
      </div>

      <ChartCard title="Campus Summary" subtitle="Performance breakdown across all 6 EVSU campuses">
        <DataTable
          loading={loading}
          columns={[
            { key: 'campus', label: 'Campus', cellStyle: { fontWeight: 500, color: 'var(--text-primary)' } },
            { key: 'total', label: 'Total', headerStyle: { textAlign: 'right' }, cellStyle: { textAlign: 'right', fontWeight: 600 } },
            { key: 'completed', label: 'Done', render: r => Number(r.completed) > 0 ? <Badge label={r.completed} color={C.success} bg={`${C.success}18`} /> : '—' },
            { key: 'pending', label: 'Pending', cellStyle: { color: 'var(--text-muted)' } },
            { key: 'completion_rate', label: 'Rate', render: r => <RateBar value={r.completion_rate} /> },
            { key: 'total_budget', label: 'Budget', render: r => fmtBudget(r.total_budget) },
          ]}
          rows={campusRows.filter(r => Number(r.total) > 0)}
          emptyText="No campus submissions yet."
        />
      </ChartCard>

      </>)}

      {showSection('sec-ranks') && (<>
      {/* ════════════════════════════════════════════════
          § 4 — BY ACADEMIC RANK
          ════════════════════════════════════════════════ */}
      <SectionHeader id="sec-ranks" title="Research Output by Academic Rank" subtitle="Who is producing research — from Instructor to Professor" icon="fas fa-user-graduate" />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))', gap: 16, marginBottom: 16 }}>
        <ChartCard title="Submissions by Rank" subtitle="Sorted from full professor down to instructor">
          {loading
            ? <SpinnerBox h={300} />
            : sortedRankRows.length === 0
              ? <EmptyChart h={300} text="No rank data for the selected filters." />
              : <div style={{ height: 300 }}><Bar data={rankChartData} options={baseBar(true)} /></div>}
        </ChartCard>
        <ChartCard title="Publications by Rank" subtitle="Published works per academic rank (same year filter)">
          {loading
            ? <SpinnerBox h={300} />
            : pubByRankSorted.length === 0
              ? <EmptyChart h={300} text="No publication data for the selected filters." />
              : <div style={{ height: 300 }}><Bar data={pubByRankChartData} options={baseBar(true)} /></div>}
        </ChartCard>
      </div>

      <ChartCard title="Rank Summary" subtitle="Distribution of faculty ranks actively producing research">
        <DataTable
          loading={loading}
          columns={[
            { key: 'rank', label: 'Academic Rank', cellStyle: { fontWeight: 500, color: 'var(--text-primary)' } },
            { key: 'total', label: 'Total', headerStyle: { textAlign: 'right' }, cellStyle: { textAlign: 'right', fontWeight: 600 } },
            { key: 'completed', label: 'Done', render: r => Number(r.completed) > 0 ? <Badge label={r.completed} color={C.success} bg={`${C.success}18`} /> : '—' },
            { key: 'pending', label: 'Pending', cellStyle: { color: 'var(--text-muted)' } },
            { key: 'completion_rate', label: 'Rate', render: r => <RateBar value={r.completion_rate} /> },
          ]}
          rows={sortedRankRows.filter(r => Number(r.total) > 0)}
          emptyText="No rank submissions yet."
        />
      </ChartCard>

      </>)}

      {showSection('sec-publications') && (<>
      {/* ════════════════════════════════════════════════
          § 5 — PUBLICATION OUTPUT
          ════════════════════════════════════════════════ */}
      <SectionHeader id="sec-publications" title="Publication Output" subtitle="Peer-reviewed works logged with status = Published" icon="fas fa-book-open" />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: 16, marginBottom: 16 }}>
        <ChartCard title="By Index Type" subtitle="Scopus, WoS, ACI, Non-indexed">
          {loading
            ? <SpinnerBox h={260} />
            : !pubIndexChart
              ? <EmptyChart h={260} text="No publications recorded yet." />
              : <div style={{ height: 260 }}><Doughnut data={pubIndexChart} options={DONUT_OPTS} /></div>}
        </ChartCard>
        <ChartCard title="Publications per Year" subtitle="Historical output trend (published only)">
          {loading
            ? <SpinnerBox h={260} />
            : pubYearSorted.length === 0
              ? <EmptyChart h={260} text="No publications with a year set." />
              : <div style={{ height: 260 }}><Line data={pubYearChart} options={LINE_OPTS} /></div>}
        </ChartCard>
      </div>

      {/* Faculty Publication Output — filtered by top FilterBar (track/quarter/date) */}
      <MidYearPublishersCard
        pubStats={pubStats}
        loading={loading}
        track={track}
        dateFrom={dateFrom}
        dateTo={dateTo}
      />

      {/* Top publishers full-width */}
      <ChartCard
        title="Top Publishers"
        subtitle={`Faculty ranked by total published works${year ? ` in ${year}` : ''} (max 10)`}
        style={{ marginBottom: 0 }}
      >
        <DataTable
          loading={loading}
          columns={[
            { key: '_pos', label: '#', headerStyle: { width: 36 }, cellStyle: { color: 'var(--text-muted)', fontWeight: 700, width: 36 }, render: (_r, i) => i + 1 },
            { key: 'name', label: 'Faculty Member', cellStyle: { fontWeight: 500, color: 'var(--text-primary)' } },
            { key: 'department', label: 'Department', cellStyle: { color: 'var(--text-muted)' } },
            { key: 'publications', label: 'Publications', headerStyle: { textAlign: 'right' },
              cellStyle: { textAlign: 'right', fontWeight: 700, color: C.primary, fontSize: '0.9375rem' } },
          ]}
          rows={pubStats?.topPublishers || []}
          emptyText="No publications recorded yet."
        />
      </ChartCard>

      </>)}

      {showSection('sec-stalled') && (<>
      {/* ════════════════════════════════════════════════
          § 6 — STALLED PROPOSALS
          ════════════════════════════════════════════════ */}
      <SectionHeader
        id="sec-stalled"
        title="Stalled Proposals"
        subtitle={`Pending review for more than ${turnaround?.stalled_threshold_days ?? 14} days`}
        icon="fas fa-triangle-exclamation"
      />

      <ChartCard title="Proposals requiring attention" style={{ marginBottom: 0 }}>
        <DataTable
          loading={loading}
          columns={[
            { key: 'title', label: 'Title', cellStyle: { fontWeight: 500, color: 'var(--text-primary)' } },
            { key: 'instructor', label: 'Instructor', render: r => `${r.first_name || ''} ${r.last_name || ''}`.trim() || '—' },
            { key: 'department', label: 'Department', cellStyle: { color: 'var(--text-muted)' } },
            { key: 'stage', label: 'Stage', render: r => <Badge label={STAGE_LABELS[r.stage] || r.stage} color={C.warning} bg={`${C.warning}18`} /> },
            { key: 'days_pending', label: 'Days Pending',
              cellStyle: { fontWeight: 700, color: C.primary },
              render: r => `${r.days_pending} days` },
          ]}
          rows={turnaround?.stalled || []}
          emptyText="✓ No stalled proposals — all proposals are progressing well."
        />
      </ChartCard>

      </>)}

      {showSection('sec-outcomes') && (<>
      {/* ════════════════════════════════════════════════
          § 7 — RESEARCH OUTCOMES MONITORING
          ════════════════════════════════════════════════ */}
      <SectionHeader
        id="sec-outcomes"
        title="Research Outcomes Monitoring"
        subtitle="What became of completed studies, institution-wide"
        icon="fas fa-arrow-up-right-dots"
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 14, marginBottom: 20 }}>
        {[
          { label: 'Overdue Studies',   value: fmt(outcomes?.overdue, '', '', '0'),      icon: 'fas fa-clock',          accentColor: C.warning },
          { label: 'Completed',         value: fmt(outcomes?.completed, '', '', '0'),    icon: 'fas fa-flag-checkered', accentColor: C.success },
          { label: 'Published',         value: fmt(outcomes?.published, '', '', '0'),    icon: 'fas fa-book-open',      accentColor: C.info },
          { label: 'Policy-Linked',     value: fmt(outcomes?.policy_linked, '', '', '0'), icon: 'fas fa-landmark',       accentColor: C.primary },
        ].map(card => <KpiCard key={card.label} {...card} loading={loading} />)}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))', gap: 16 }}>
        <ChartCard title="Tech Transfer by Stage" subtitle="Active tech-transfer cases across the pipeline">
          {loading
            ? <SpinnerBox h={200} />
            : (
              <StageBreakdownList
                rows={outcomes?.tech_transfer_by_stage || []}
                labels={TECH_TRANSFER_STAGES}
                color={C.accent}
                emptyText="No tech transfer cases recorded yet."
              />
            )}
        </ChartCard>
        <ChartCard title="Commercialization by Stage" subtitle="Commercialization records across the pipeline">
          {loading
            ? <SpinnerBox h={200} />
            : (
              <StageBreakdownList
                rows={outcomes?.commercialization_by_stage || []}
                labels={COMMERCIALIZATION_STAGES}
                color={C.success}
                emptyText="No commercialization records yet."
              />
            )}
        </ChartCard>
      </div>

      </>)}

      {showSection('sec-funding') && (<>
      {/* ════════════════════════════════════════════════
          § 8 — FUNDING ALREADY RECEIVED, BY DOST SOURCE
          ════════════════════════════════════════════════ */}
      <SectionHeader
        id="sec-funding"
        title="Funding by Source"
        subtitle="Funding already received, per DOST Survey category — distinct from the funding/tech-transfer/commercialization potential tags on Research"
        icon="fas fa-sack-dollar"
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))', gap: 16, marginBottom: 20 }}>
        <ChartCard title="Proposals by Funding Source" subtitle="Count of proposals with at least one presenter entry in each category">
          {loading
            ? <SpinnerBox h={200} />
            : (
              <StageBreakdownList
                rows={fundingSourceRows.map(r => ({ stage: r.source, count: r.proposal_count }))}
                labels={FUNDING_SOURCE_LABELS}
                color={C.primary}
                emptyText="No funding sources recorded yet."
              />
            )}
        </ChartCard>
        <ChartCard title="Total Amount by Funding Source">
          <DataTable
            loading={loading}
            columns={[
              { key: 'source', label: 'Source', render: r => FUNDING_SOURCE_LABELS[r.source] || r.source },
              { key: 'proposal_count', label: 'Proposals', headerStyle: { textAlign: 'right' }, cellStyle: { textAlign: 'right', fontWeight: 600 } },
              { key: 'total_amount', label: 'Total Amount', headerStyle: { textAlign: 'right' }, cellStyle: { textAlign: 'right' }, render: r => fmtBudget(r.total_amount) },
            ]}
            rows={fundingSourceRows}
            emptyText="No funding sources recorded yet."
          />
        </ChartCard>
      </div>

      </>)}

    </div>
  );
}
