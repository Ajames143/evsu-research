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
import { Link } from 'react-router-dom';
import { useFetch }      from '../hooks/useFetch.js';
import { useFilters }    from '../hooks/useFilters.js';
import FilterBar         from '../components/ui/FilterBar.jsx';
import { formatDate }    from '../utils/helpers.js';
import { useOrgUnits } from '../hooks/useOrgUnits.js';
import StatusBadge       from '../components/ui/StatusBadge.jsx';
import { FEATURES } from '../config/features.js';

// ── helpers ───────────────────────────────────────────────────────────────────

const STAGE_ORDER = [
  'draft', 'submitted', 'research_hearing', 'in_house_review', 'review_completed',
  'revision', 'deferred', 'approved', 'ongoing', 'suspended', 'completed', 'terminated', 'rejected',
];

const STAGE_LABELS = {
  draft:            'Draft',
  submitted:        'Submitted',
  research_hearing: 'For Research Hearing',
  in_house_review:  'For In-House Review',
  review_completed: 'Hearing/Review Completed',
  revision:         'For Revision',
  deferred:         'Deferred',
  rejected:         'Not Approved',
  suspended:        'Suspended',
  terminated:       'Terminated',
  approved:         'Approved – For Implementation',
  ongoing:          'Ongoing',
  completed:        'Completed',
};

const TYPE_LABELS = {
  proposal:       'Proposal',
  complete_paper: 'Complete Paper',
};

function SubmissionTypeBadge({ type }) {
  const isComplete = type === 'complete_paper';
  return (
    <span style={{
      display: 'inline-block',
      padding: '3px 10px',
      borderRadius: 'var(--radius-full)',
      fontSize: 'var(--text-xs)',
      fontWeight: 600,
      background: isComplete ? 'var(--color-secondary-light)' : 'var(--color-info-light)',
      color:      isComplete ? 'var(--color-secondary)'       : 'var(--color-info)',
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

/** Query keys this page filters on — a subset of server/domain/proposalFilters.js. */
const MONITORING_FIELDS = {
  search: 'text',
  submission_type: 'value',
  stage: 'value',
  cycle_year: 'value',
  campus: 'list',
  stale: 'value',
};

export default function Monitoring() {
  // Campuses and schools are admin-managed data (System Configuration).
  const { campusNames } = useOrgUnits();

  // Filters live in the URL (server/domain/proposalFilters.js — the same spec
  // as the Research list), so the page is bookmarkable and back/forward works.
  const filters = useFilters(MONITORING_FIELDS);
  const { values, params, filterParams } = filters;

  const { data: listData,    loading: listLoading,    error: listError,    refetch }
    = useFetch('/monitoring', { ...params, per_page: 20 });
  const { data: summaryData, loading: summaryLoading }
    = useFetch('/monitoring/summary', filterParams);

  const rows    = listData?.data   || [];
  const meta    = listData?.meta   || {};
  const totals  = summaryData?.totals   || {};
  const cycles  = summaryData?.cycle_years || [];
  const staleDays = summaryData?.stale_days || 30;

  const setPage = filters.setPage;
  const staleActive = values.stale === 'true';

  const fields = [
    { key: 'search', type: 'search', placeholder: 'Search title, ref code, researcher…' },
    { key: 'submission_type', type: 'select', label: 'Type', allLabel: 'All Types', options: [
      { value: 'proposal', label: 'Proposals' }, { value: 'complete_paper', label: 'Complete Papers' },
    ] },
    { key: 'stage', type: 'select', label: 'Stage', allLabel: 'All Stages', options: STAGE_ORDER.map(st => ({ value: st, label: STAGE_LABELS[st] })) },
    { key: 'cycle_year', type: 'select', label: 'Cycle', allLabel: 'All Cycles', options: cycles.map(y => ({ value: String(y), label: String(y) })) },
    { key: 'campus', type: 'multi', label: 'Campus', options: campusNames.map(c => ({ value: c, label: c })) },
    { key: 'stale', type: 'chip', label: `Stale (> ${staleDays} days)` },
  ];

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
            onClick={() => filters.set('stale', staleActive ? '' : 'true')}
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
      <FilterBar fields={fields} filters={filters} />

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
                {['Ref Code', 'Title / Researcher', 'Type', 'Stage', 'Progress', FEATURES.evaluatorScoring && 'Score', 'Days in Stage', 'Last Progress', 'Campus', ''].filter(h => h !== false).map((h, i) => (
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

                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                      <SubmissionTypeBadge type={row.submission_type} />
                    </td>

                    {/* Stage */}
                    <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <StatusBadge kind="stage" status={row.stage} submissionType={row.submission_type} />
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
                    {FEATURES.evaluatorScoring && <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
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
                    </td>}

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
                aria-label="Previous page"
                title="Previous page"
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
                aria-label="Next page"
                title="Next page"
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
