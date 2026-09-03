/**
 * Monitoring & Evaluation — admin-only oversight page.
 *
 * Shows a summary banner (total, in-review, ongoing, completed, stale)
 * and a paginated, filterable table of every submission — both Proposals
 * and Complete Papers — with their current stage, review score, and
 * progress percentage so the admin can answer "where is everything, and
 * what is stalled?" without visiting each record individually.
 *
 * All write actions (seating a panel, recording a decision, advancing a
 * stage) still happen on their own pages; this is deliberately read-only.
 */
import { useState, useCallback, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useFetch }      from '../hooks/useFetch.js';
import { formatDate }    from '../utils/helpers.js';
import { STATUS_COLORS, CAMPUS_OPTIONS } from '../utils/constants.js';

// ── helpers ───────────────────────────────────────────────────────────────────

const STAGE_ORDER = [
  'draft', 'submitted', 'research_hearing', 'in_house_review',
  'revision', 'approved', 'ongoing', 'completed', 'rejected',
];

const STAGE_LABELS = {
  draft:            'Draft',
  submitted:        'Submitted',
  research_hearing: 'Research Hearing',
  in_house_review:  'In-House Review',
  revision:         'For Revision',
  approved:         'Approved',
  ongoing:          'Ongoing',
  completed:        'Completed',
  rejected:         'Rejected',
};

const TYPE_LABELS = {
  proposal:       'Proposal',
  complete_paper: 'Complete Paper',
};

function stageBadge(stage) {
  const color = STATUS_COLORS[stage] || '#6B7280';
  return (
    <span style={{
      display: 'inline-block',
      padding: '2px 10px',
      borderRadius: '999px',
      fontSize: '0.72rem',
      fontWeight: 600,
      letterSpacing: '0.03em',
      background: color + '22',
      color,
      border: `1px solid ${color}55`,
      whiteSpace: 'nowrap',
    }}>
      {STAGE_LABELS[stage] || stage}
    </span>
  );
}

function typeBadge(type) {
  const isComplete = type === 'complete_paper';
  return (
    <span style={{
      display: 'inline-block',
      padding: '2px 10px',
      borderRadius: '999px',
      fontSize: '0.72rem',
      fontWeight: 600,
      background: isComplete ? '#8B5CF622' : '#3B82F622',
      color:      isComplete ? '#7C3AED'   : '#2563EB',
      border:     `1px solid ${isComplete ? '#8B5CF655' : '#3B82F655'}`,
      whiteSpace: 'nowrap',
    }}>
      {TYPE_LABELS[type] || type}
    </span>
  );
}

function ProgressMini({ pct }) {
  const p = Number(pct) || 0;
  const color = p === 100 ? 'var(--color-success)' : p >= 50 ? 'var(--color-primary)' : '#F59E0B';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 90 }}>
      <div style={{ flex: 1, height: 6, borderRadius: 3, background: 'var(--border-color)', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${p}%`, background: color, borderRadius: 3, transition: 'width 0.3s' }} />
      </div>
      <span style={{ fontSize: '0.78rem', fontWeight: 600, color, minWidth: 32, textAlign: 'right' }}>{p}%</span>
    </div>
  );
}

function SummaryTile({ icon, label, value, sub, color, loading }) {
  return (
    <div className="card" style={{ flex: '1 1 140px', minWidth: 130, padding: 'var(--space-5)' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-3)' }}>
        <div style={{
          width: 40, height: 40, borderRadius: 10,
          background: (color || 'var(--color-primary)') + '18',
          display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        }}>
          <i className={`fas ${icon}`} style={{ color: color || 'var(--color-primary)', fontSize: '1.1rem' }} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 500 }}>{label}</div>
          {loading
            ? <div style={{ height: 28, width: 50, borderRadius: 4, background: 'var(--border-color)', marginTop: 4 }} />
            : <div style={{ fontSize: '1.6rem', fontWeight: 800, lineHeight: 1.1, color: color || 'var(--text-primary)' }}>{value ?? '—'}</div>
          }
          {sub && <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: 2 }}>{sub}</div>}
        </div>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function Monitoring() {
  const [searchParams, setSearchParams] = useSearchParams();

  // Controlled filter state — read from URL so the page is bookmarkable and
  // the browser's back button restores the exact filter set the admin left on.
  const [filters, setFilters] = useState({
    type:       searchParams.get('type')       || '',
    stage:      searchParams.get('stage')      || '',
    cycle_year: searchParams.get('cycle_year') || '',
    campus:     searchParams.get('campus')     || '',
    stale:      searchParams.get('stale')      || '',
    search:     searchParams.get('search')     || '',
    page:       searchParams.get('page')       || '1',
  });

  const [searchInput, setSearchInput] = useState(filters.search);

  // Debounce search to avoid a request per keystroke
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters(f => ({ ...f, search: searchInput, page: '1' }));
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Keep URL in sync with filter state (replaces history entry rather than
  // pushing, so the filter changes don't pile up in the back-button stack).
  useEffect(() => {
    const p = {};
    Object.entries(filters).forEach(([k, v]) => { if (v) p[k] = v; });
    setSearchParams(p, { replace: true });
  }, [filters, setSearchParams]);

  // Build query strings for both endpoints
  const qs = new URLSearchParams();
  Object.entries(filters).forEach(([k, v]) => { if (v) qs.set(k, v); });
  qs.set('per_page', '20');

  const summaryQs = new URLSearchParams();
  ['type', 'stage', 'cycle_year', 'campus', 'stale', 'search'].forEach(k => {
    if (filters[k]) summaryQs.set(k, filters[k]);
  });

  const { data: listData,    loading: listLoading,    error: listError,    refetch }
    = useFetch(`/monitoring?${qs}`);
  const { data: summaryData, loading: summaryLoading }
    = useFetch(`/monitoring/summary?${summaryQs}`);

  const rows    = listData?.data   || [];
  const meta    = listData?.meta   || {};
  const totals  = summaryData?.totals   || {};
  const cycles  = summaryData?.cycle_years || [];
  const staleDays = summaryData?.stale_days || 30;

  const setFilter = useCallback((key, val) => {
    setFilters(f => ({ ...f, [key]: val, page: '1' }));
  }, []);

  const setPage = useCallback((p) => {
    setFilters(f => ({ ...f, page: String(p) }));
  }, []);

  const staleActive = filters.stale === 'true';

  return (
    <div className="content animate-in">
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="content__header">
        <div>
          <h1 className="content__title">
            <i className="fas fa-chart-line" style={{ color: 'var(--color-primary)', marginRight: 'var(--space-2)' }} />
            Monitoring &amp; Evaluation
          </h1>
          <p className="content__subtitle">
            Admin oversight of all Proposals and Complete Papers across every stage.
          </p>
        </div>
        <div className="content__actions">
          <button
            className={`btn ${staleActive ? 'btn--warning' : 'btn--ghost'}`}
            onClick={() => setFilter('stale', staleActive ? '' : 'true')}
            title={`Show only submissions inactive for more than ${staleDays} days`}
          >
            <i className="fas fa-exclamation-triangle" />
            {staleActive ? 'Showing Stale Only' : 'Show Stale'}
            {!staleActive && (totals.stale > 0) && (
              <span style={{
                marginLeft: 6, background: '#EF4444', color: '#fff',
                borderRadius: '999px', fontSize: '0.72rem', padding: '1px 7px', fontWeight: 700,
              }}>{totals.stale}</span>
            )}
          </button>
          <button className="btn btn--ghost" onClick={refetch} title="Refresh">
            <i className={`fas fa-sync-alt${listLoading ? ' fa-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* ── Summary tiles ─────────────────────────────────────────────── */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-4)', marginBottom: 'var(--space-5)' }}>
        <SummaryTile icon="fa-layer-group"          label="Total"          value={totals.total}          color="var(--color-primary)" loading={summaryLoading} />
        <SummaryTile icon="fa-file-alt"             label="Proposals"      value={totals.proposals}      color="#3B82F6"              loading={summaryLoading} />
        <SummaryTile icon="fa-file-circle-check"    label="Complete Papers" value={totals.complete_papers} color="#8B5CF6"           loading={summaryLoading} />
        <SummaryTile icon="fa-hourglass-half"       label="In Review"      value={totals.in_review}      color="#F59E0B"              loading={summaryLoading} />
        <SummaryTile icon="fa-spinner"              label="Ongoing"        value={totals.ongoing}        color="#06B6D4"              loading={summaryLoading} />
        <SummaryTile icon="fa-check-circle"         label="Completed Stage" value={totals.completed}     color="#10B981"              loading={summaryLoading} />
        <SummaryTile icon="fa-exclamation-triangle" label="Stale"          value={totals.stale}          sub={`> ${staleDays} days`} color="#EF4444" loading={summaryLoading} />
        <SummaryTile icon="fa-tasks"                label="Avg Progress"   value={totals.avg_progress != null ? `${totals.avg_progress}%` : '—'} color="#7C3AED" loading={summaryLoading} />
      </div>

      {/* ── Filters ───────────────────────────────────────────────────── */}
      <div className="card" style={{ marginBottom: 'var(--space-5)', padding: 'var(--space-4)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)', alignItems: 'center' }}>

          {/* Search */}
          <div style={{ position: 'relative', flex: '1 1 220px', minWidth: 180 }}>
            <i className="fas fa-search" style={{
              position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)',
              color: 'var(--text-muted)', pointerEvents: 'none',
            }} />
            <input
              id="monitoring-search"
              className="form-input"
              style={{ paddingLeft: 32 }}
              placeholder="Search title, ref code, researcher…"
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
            />
          </div>

          {/* Type */}
          <select
            id="monitoring-type"
            className="form-select"
            style={{ flex: '1 1 160px', minWidth: 140 }}
            value={filters.type}
            onChange={e => setFilter('type', e.target.value)}
          >
            <option value="">All Types</option>
            <option value="proposal">Proposals</option>
            <option value="complete_paper">Complete Papers</option>
          </select>

          {/* Stage */}
          <select
            id="monitoring-stage"
            className="form-select"
            style={{ flex: '1 1 180px', minWidth: 150 }}
            value={filters.stage}
            onChange={e => setFilter('stage', e.target.value)}
          >
            <option value="">All Stages</option>
            {STAGE_ORDER.map(s => (
              <option key={s} value={s}>{STAGE_LABELS[s]}</option>
            ))}
          </select>

          {/* Cycle year */}
          <select
            id="monitoring-cycle"
            className="form-select"
            style={{ flex: '1 1 130px', minWidth: 110 }}
            value={filters.cycle_year}
            onChange={e => setFilter('cycle_year', e.target.value)}
          >
            <option value="">All Cycles</option>
            {cycles.map(y => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>

          {/* Campus */}
          <select
            id="monitoring-campus"
            className="form-select"
            style={{ flex: '1 1 140px', minWidth: 120 }}
            value={filters.campus}
            onChange={e => setFilter('campus', e.target.value)}
          >
            <option value="">All Campuses</option>
            {CAMPUS_OPTIONS.map(c => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          {/* Reset */}
          {(filters.type || filters.stage || filters.cycle_year || filters.campus || filters.search || filters.stale) && (
            <button
              className="btn btn--ghost"
              onClick={() => {
                setFilters({ type: '', stage: '', cycle_year: '', campus: '', stale: '', search: '', page: '1' });
                setSearchInput('');
              }}
            >
              <i className="fas fa-times" /> Clear
            </button>
          )}
        </div>
      </div>

      {/* ── Error ─────────────────────────────────────────────────────── */}
      {listError && (
        <div className="alert alert--danger" style={{ marginBottom: 'var(--space-4)' }}>
          <i className="fas fa-exclamation-circle" /> {listError}
        </div>
      )}

      {/* ── Table ─────────────────────────────────────────────────────── */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
            <thead>
              <tr style={{ background: 'var(--sidebar-bg)', borderBottom: '2px solid var(--border-color)' }}>
                {['Ref Code', 'Title / Researcher', 'Type', 'Stage', 'Progress', 'Score', 'Days in Stage', 'Last Progress', 'Campus', ''].map((h, i) => (
                  <th key={i} style={{
                    padding: '10px 14px', textAlign: 'left',
                    fontSize: '0.75rem', fontWeight: 700,
                    color: 'var(--text-muted)', letterSpacing: '0.04em',
                    whiteSpace: 'nowrap',
                  }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {listLoading && (
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    {Array.from({ length: 10 }).map((_, j) => (
                      <td key={j} style={{ padding: '12px 14px' }}>
                        <div style={{ height: 14, borderRadius: 4, background: 'var(--border-color)', width: j === 1 ? 180 : 70 }} />
                      </td>
                    ))}
                  </tr>
                ))
              )}

              {!listLoading && rows.length === 0 && (
                <tr>
                  <td colSpan={10} style={{ padding: '48px 20px', textAlign: 'center' }}>
                    <i className="fas fa-search" style={{ fontSize: '2rem', color: 'var(--text-muted)', display: 'block', marginBottom: 12 }} />
                    <div style={{ color: 'var(--text-muted)' }}>No submissions match the current filters.</div>
                  </td>
                </tr>
              )}

              {!listLoading && rows.map(row => {
                const isStale = row.is_stale;
                const researcher = `${row.first_name} ${row.last_name}`;
                return (
                  <tr
                    key={row.id}
                    style={{
                      borderBottom: '1px solid var(--border-color)',
                      background: isStale ? '#EF444408' : 'transparent',
                      transition: 'background 0.15s',
                    }}
                    onMouseEnter={e => e.currentTarget.style.background = isStale ? '#EF444415' : 'var(--sidebar-bg)'}
                    onMouseLeave={e => e.currentTarget.style.background = isStale ? '#EF444408' : 'transparent'}
                  >
                    {/* Ref Code */}
                    <td style={{ padding: '12px 14px', fontFamily: 'monospace', fontSize: '0.78rem', whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>
                      {row.reference_code || <span style={{ fontStyle: 'italic' }}>—</span>}
                    </td>

                    {/* Title + Researcher */}
                    <td style={{ padding: '12px 14px', maxWidth: 320 }}>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.3, marginBottom: 3 }}>
                        {row.title || <span style={{ fontStyle: 'italic', color: 'var(--text-muted)' }}>Untitled</span>}
                      </div>
                      <Link
                        to={`/faculty/${row.faculty_id}`}
                        style={{ fontSize: '0.78rem', color: 'var(--color-primary)', textDecoration: 'none' }}
                      >
                        {researcher}
                      </Link>
                      {row.department && (
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginLeft: 4 }}>
                          · {row.department}
                        </span>
                      )}
                    </td>

                    {/* Type */}
                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                      {typeBadge(row.submission_type)}
                    </td>

                    {/* Stage */}
                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        {stageBadge(row.stage)}
                        {isStale && (
                          <span title={`Stale: no movement in ${row.days_in_stage} days`}>
                            <i className="fas fa-exclamation-triangle" style={{ color: '#EF4444', fontSize: '0.78rem' }} />
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Progress */}
                    <td style={{ padding: '12px 14px' }}>
                      <ProgressMini pct={row.progress_percent} />
                    </td>

                    {/* Score */}
                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                      {row.avg_score != null ? (
                        <span style={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                          {row.avg_score}
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', fontWeight: 400 }}>
                            {' '}({row.scored_reviews}/{row.panel_size})
                          </span>
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.78rem' }}>
                          {row.panel_size > 0
                            ? `${row.scored_reviews}/${row.panel_size} scored`
                            : '—'}
                        </span>
                      )}
                    </td>

                    {/* Days in stage */}
                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                      {row.days_in_stage != null ? (
                        <span style={{ color: isStale ? '#EF4444' : 'var(--text-secondary)', fontWeight: isStale ? 700 : 400 }}>
                          {row.days_in_stage}d
                        </span>
                      ) : '—'}
                    </td>

                    {/* Last progress update */}
                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {row.last_progress_at
                        ? (
                          <span title={formatDate(row.last_progress_at)}>
                            {formatDate(row.last_progress_at)}
                            <span style={{ marginLeft: 4, fontSize: '0.72rem' }}>
                              ({row.progress_updates} update{row.progress_updates !== 1 ? 's' : ''})
                            </span>
                          </span>
                        ) : <span style={{ fontStyle: 'italic' }}>none</span>}
                    </td>

                    {/* Campus */}
                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                      {row.campus || '—'}
                    </td>

                    {/* Actions */}
                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                      <Link
                        to={`/research/${row.id}`}
                        className="btn btn--ghost"
                        style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                        title="Open submission"
                      >
                        <i className="fas fa-external-link-alt" />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* ── Pagination ───────────────────────────────────────────────── */}
        {!listLoading && meta.last_page > 1 && (
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '12px 20px', borderTop: '1px solid var(--border-color)',
            fontSize: '0.83rem', color: 'var(--text-muted)',
          }}>
            <span>
              Showing {((meta.page - 1) * meta.per_page) + 1}–{Math.min(meta.page * meta.per_page, meta.total)} of {meta.total}
            </span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                className="btn btn--ghost"
                style={{ padding: '4px 10px' }}
                disabled={meta.page <= 1}
                onClick={() => setPage(meta.page - 1)}
              >
                <i className="fas fa-chevron-left" />
              </button>
              {Array.from({ length: meta.last_page }, (_, i) => i + 1)
                .filter(p => Math.abs(p - meta.page) <= 2 || p === 1 || p === meta.last_page)
                .reduce((acc, p, idx, arr) => {
                  if (idx > 0 && p - arr[idx - 1] > 1) acc.push('…');
                  acc.push(p);
                  return acc;
                }, [])
                .map((p, i) =>
                  p === '…'
                    ? <span key={`e${i}`} style={{ padding: '4px 6px' }}>…</span>
                    : (
                      <button
                        key={p}
                        className={`btn ${p === meta.page ? 'btn--primary' : 'btn--ghost'}`}
                        style={{ padding: '4px 10px', minWidth: 34 }}
                        onClick={() => setPage(p)}
                      >
                        {p}
                      </button>
                    )
                )
              }
              <button
                className="btn btn--ghost"
                style={{ padding: '4px 10px' }}
                disabled={meta.page >= meta.last_page}
                onClick={() => setPage(meta.page + 1)}
              >
                <i className="fas fa-chevron-right" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
