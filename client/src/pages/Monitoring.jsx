/**
 * Monitoring & Evaluation oversight for administrators and M&E officers.
 *
 * Shows a summary banner (total, in-review, ongoing, completed, stale)
 * and a paginated, filterable table of every submission — both Proposals
 * and Complete Papers — with their current stage, review score, and
 * progress percentage so the admin can answer "where is everything, and
 * what is stalled?" without visiting each record individually.
 *
 * The workbook import is available alongside the oversight filters.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useFetch }      from '../hooks/useFetch.js';
import { useFilters }    from '../hooks/useFilters.js';
import FilterBar         from '../components/ui/FilterBar.jsx';
import { TRACK_OPTIONS } from '../components/ui/ResearchTrackDropdown.jsx';
import { formatDate }    from '../utils/helpers.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import StatusBadge       from '../components/ui/StatusBadge.jsx';
import SummaryCard       from '../components/ui/SummaryCard.jsx';
import Pagination, { DEFAULT_TABLE_PAGE_SIZE, TABLE_PAGE_SIZES } from '../components/ui/Pagination.jsx';
import WaysForwardBadges from '../components/proposals/WaysForwardBadges.jsx';
import AccomplishmentImportModal from '../components/proposals/AccomplishmentImportModal.jsx';
import { FINDINGS, FindingBadge, FollowUpBadge } from '../components/proposals/EvaluationHistory.jsx';
import { FEATURES } from '../config/features.js';
import { ACADEMIC_RANKS, WAYS_FORWARD_OPTIONS, researchStatusOf } from '../utils/constants.js';

const TABLE_HEADERS = [
  'ID', 'Title / Researcher', 'Type', 'Stage',
  ...(FEATURES.evaluatorScoring ? ['Score'] : []),
  'Days in Stage', 'Last Progress', 'Campus', 'Planned Ways Forward',
];

/** Type tabs above the filters, as on the Research page. `count` reads the summary totals. */
const TYPE_TABS = [
  { key: 'all',            label: 'All Research',    icon: 'fa-layer-group',       count: t => t.total },
  { key: 'proposal',       label: 'Proposals',       icon: 'fa-file-lines',        count: t => t.proposals },
  { key: 'complete_paper', label: 'Complete Papers', icon: 'fa-file-circle-check', count: t => t.complete_papers },
  { key: 'ongoing',        label: 'Ongoing',         icon: 'fa-spinner',           count: t => t.ongoing },
];

// ── helpers ───────────────────────────────────────────────────────────────────

const STAGE_ORDER = [
  'draft', 'submitted', 'research_hearing', 'in_house_review', 'review_completed',
  'revision', 'deferred', 'approved', 'ongoing', 'suspended', 'completed', 'terminated', 'rejected',
  // Shown for complete papers that were presented or published (server DISPLAY_STAGE_EXPR).
  'presented', 'published',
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
  approved:         'Approved – For In-House Review',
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

// ── Main page ─────────────────────────────────────────────────────────────────

/** Query keys this page filters on — a subset of server/domain/proposalFilters.js. */
const MONITORING_FIELDS = {
  search: 'text',
  submission_type: 'value',
  stage: 'value',
  cycle_year: 'value',
  campus: 'list',
  department: 'list',
  academic_rank: 'value',
  category: 'value',
  date_from: 'value',
  date_to: 'value',
  deadline: 'value',
  evaluation: 'value',
  finding: 'value',
  follow_up: 'value',
  planned_pathway: 'value',
  track: 'value',
  stale: 'value',
};

export default function Monitoring() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const isOfficer = user?.role === 'monitoring_viewer';
  const canOpenRecords = isAdmin || isOfficer;
  const [importOpen, setImportOpen] = useState(false);
  const [perPage, setPerPage] = useState(DEFAULT_TABLE_PAGE_SIZE);
  const headers = [
    ...TABLE_HEADERS,
    // The officer's own work: the latest evaluation and where its follow-up stands.
    ...(isOfficer ? ['Latest Finding'] : []),
    ...(canOpenRecords ? ['Actions'] : []),
  ];

  // Filters live in the URL (server/domain/proposalFilters.js — the same spec
  // as the Research list), so the page is bookmarkable and back/forward works.
  const filters = useFilters(MONITORING_FIELDS);
  const { values, params, filterParams } = filters;

  const { data: listData, loading: listLoading, error: listError, refetch: refetchList }
    = useFetch('/monitoring', { ...params, per_page: perPage });
  const { data: summaryData, loading: summaryLoading, error: summaryError, refetch: refetchSummary }
    = useFetch('/monitoring/summary', filterParams);
  // Faceted counts: the stage dropdown counts every filter but stage, and the
  // type tabs every filter but type and stage (the Ongoing tab is a stage).
  const without = (...keys) => Object.fromEntries(Object.entries(filterParams).filter(([key]) => !keys.includes(key)));
  const { data: stageFacet, refetch: refetchStageFacet } = useFetch('/monitoring/summary', without('stage'));
  const { data: typeFacet, refetch: refetchTypeFacet } = useFetch('/monitoring/summary', without('submission_type', 'stage'));
  const refresh = () => Promise.all([refetchList(), refetchSummary(), refetchStageFacet(), refetchTypeFacet()]);
  const { data: categories } = useFetch(isOfficer ? '/categories' : null);
  const exportParams = new URLSearchParams();
  for (const [key, value] of Object.entries(filterParams)) {
    for (const item of [value].flat()) exportParams.append(key, item);
  }

  const rows    = listError ? [] : listData?.data || [];
  const meta    = listData?.meta   || {};
  const rowOffset = ((meta.page ?? 1) - 1) * (meta.per_page ?? perPage);
  const totals  = summaryData?.totals   || {};
  const cycles  = summaryData?.cycle_years || [];
  const campuses = summaryData?.campuses || [];
  const departments = summaryData?.departments || [];
  const staleDays = summaryData?.stale_days || 30;

  const setPage = filters.setPage;
  const staleActive = values.stale === 'true';

  const stageCounts = {};
  for (const row of stageFacet?.by_stage || []) stageCounts[row.stage] = (stageCounts[row.stage] || 0) + row.count;
  const stageTotal = stageFacet?.totals?.total;
  const tabTotals = typeFacet?.totals || {};
  const activeTab = values.stage === 'ongoing' && !values.submission_type ? 'ongoing' : (values.submission_type || 'all');
  const selectTab = (key) => {
    const stage = values.stage === 'ongoing' ? '' : (values.stage || '');
    if (key === 'ongoing') filters.setMany({ submission_type: '', stage: 'ongoing' });
    else filters.setMany({ submission_type: key === 'all' ? '' : key, stage });
  };

  // The Research page's order: search, status, output, rank, campus, department,
  // year, date. The officer's evaluation filters follow behind "More filters".
  const primaryFields = [
    { key: 'search', type: 'search', placeholder: values.track === 'presentation'
      ? 'Search presentation or paper title, ref code, researcher…'
      : 'Search title, ref code, researcher…' },
    { key: 'stage', type: 'select', label: 'Stage', icon: 'fa-flag',
      allLabel: stageTotal == null ? 'All Stages' : `All Stages (${stageTotal})`,
      options: STAGE_ORDER.map(st => ({ value: st, label: STAGE_LABELS[st] || st, count: stageFacet ? (stageCounts[st] || 0) : undefined })) },
    ...(isOfficer ? [
      // Research Output: the same tracks as the Research page's dropdown (domain/proposalFilters `track`).
      { key: 'track', type: 'select', label: 'Research Output', icon: 'fa-diagram-project', allLabel: 'All Research Outputs',
        options: TRACK_OPTIONS.filter(option => option.key !== 'all').map(option => ({ value: option.key, label: option.label })) },
      { key: 'academic_rank', type: 'select', label: 'Academic rank', icon: 'fa-user-graduate', allLabel: 'All Academic Ranks', options: ACADEMIC_RANKS.map(rank => ({ value: rank, label: rank })) },
    ] : []),
    { key: 'campus', type: 'multi', label: 'Campus', icon: 'fa-building-columns', options: campuses.map(name => ({ value: name, label: name })) },
    { key: 'department', type: 'multi', label: 'Department', icon: 'fa-sitemap', options: departments.map(name => ({ value: name, label: name })) },
    { key: 'cycle_year', type: 'select', label: 'Year', icon: 'fa-calendar', allLabel: 'All Years', options: cycles.map(y => ({ value: String(y), label: String(y) })) },
    ...(isOfficer ? [
      { key: 'date_from', from: 'date_from', to: 'date_to', type: 'dateRange', label: 'Filing date' },
    ] : []),
    { key: 'planned_pathway', type: 'select', label: 'Planned Way Forward', icon: 'fa-route', allLabel: 'All Planned Ways Forward', options: WAYS_FORWARD_OPTIONS },
  ];
  const moreFields = isOfficer ? [
    { key: 'category', type: 'select', label: 'Research category', icon: 'fa-tags', allLabel: 'All Categories', options: (categories?.data?.categories || []).map(category => ({ value: category.id, label: category.name })) },
    { key: 'deadline', type: 'select', label: 'Deadline', icon: 'fa-hourglass-end', allLabel: 'All Deadlines', options: [{ value: 'overdue', label: 'Overdue' }] },
    { key: 'evaluation', type: 'select', label: 'Officer evaluation', icon: 'fa-clipboard-check', allLabel: 'All Evaluation States', options: [{ value: 'pending', label: 'Awaiting officer evaluation' }] },
    { key: 'finding', type: 'select', label: 'Latest finding', icon: 'fa-magnifying-glass-chart', allLabel: 'All Findings', options: Object.entries(FINDINGS).map(([value, label]) => ({ value, label })) },
    { key: 'follow_up', type: 'select', label: 'Follow-up', icon: 'fa-reply', allLabel: 'All Follow-ups', options: [
      { value: 'unresolved', label: 'All open follow-ups' },
      { value: 'responded', label: 'Researcher responded' },
      { value: 'overdue', label: 'Overdue' },
      { value: 'open', label: 'Awaiting response' },
      { value: 'resolved', label: 'Resolved' },
    ] },
  ] : [];
  // Chip fields render no control (the tabs and the Show Stale button set them),
  // so they lead the list rather than counting as "More filters".
  const chipFields = [
    { key: 'submission_type', type: 'chip', label: 'Type', hideChip: true },
    { key: 'stale', type: 'chip', label: `Stale (> ${staleDays} days)` },
  ];
  const fields = [...chipFields, ...primaryFields, ...moreFields];
  const recordCount = !listLoading && !listError && meta.total != null
    ? `${meta.total} record${meta.total === 1 ? '' : 's'}`
    : null;

  return (
    <div className="content animate-in">
      {/* ── Header ─────────────────────────────────────────────────────── */}
      <div className="content__header">
        <div>
          <h1 className="content__title">
            <i className="fas fa-chart-line" style={{ color: 'var(--color-primary)', marginRight: 'var(--space-2)' }} />
            {isAdmin ? 'Monitoring' : 'Research Records'}
          </h1>
          <p className="content__subtitle">
            Track all Proposals and Complete Papers across every stage.
          </p>
        </div>
        <div className="content__actions">
          {isAdmin && <button type="button" className="btn btn--secondary" onClick={() => setImportOpen(true)}>
            <i className="fas fa-file-import" aria-hidden="true" /> Import Excel
          </button>}
          {isOfficer && <a className="btn btn--secondary" href={`/api/monitoring/export?${exportParams}`}>Export Excel</a>}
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
          <button className="btn btn--ghost" onClick={refresh} title="Refresh" disabled={listLoading || summaryLoading}>
            <i className={`fas fa-sync-alt${listLoading || summaryLoading ? ' fa-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {importOpen && <AccomplishmentImportModal onClose={() => setImportOpen(false)} onImported={refresh} />}

      {/* ── Type tabs (All Research / Proposals / Complete Papers / Ongoing) ── */}
      <div className="filter-chips" style={{ marginBottom: 'var(--space-4)' }}>
        {TYPE_TABS.map(tab => {
          const isActive = activeTab === tab.key;
          const count = typeFacet ? tab.count(tabTotals) ?? 0 : null;
          return (
            <button
              key={tab.key}
              type="button"
              className={`filter-chip${isActive ? ' filter-chip--active' : ''}`}
              aria-pressed={isActive}
              onClick={() => selectTab(tab.key)}
            >
              <i className={`fas ${tab.icon}`} aria-hidden="true" style={{ marginRight: 6 }} />
              {tab.label}
              {count != null && <span className="filter-chip__count">{count}</span>}
            </button>
          );
        })}
      </div>

      {/* ── Filters ───────────────────────────────────────────────────── */}
      <FilterBar
        fields={fields}
        filters={filters}
        variant="pills"
        primaryCount={chipFields.length + primaryFields.length}
        actions={recordCount && <span aria-live="polite">{recordCount}</span>}
      />

      {/* ── Summary tiles ─────────────────────────────────────────────── */}
      {summaryError && <div className="alert alert--danger" role="alert">Unable to load the monitoring summary. {summaryError}</div>}
      <div className="summary-cards">
        <SummaryCard icon="fa-layer-group" label="Total" value={totals.total} loading={summaryLoading} />
        <SummaryCard icon="fa-file-lines" label="Proposals" value={totals.proposals} loading={summaryLoading} />
        <SummaryCard icon="fa-file-circle-check" label="Complete Papers" value={totals.complete_papers} loading={summaryLoading} />
        <SummaryCard icon="fa-hourglass-half" label="In Review" value={totals.in_review} loading={summaryLoading} />
        <SummaryCard icon="fa-spinner" label="Ongoing" value={totals.ongoing} loading={summaryLoading} />
        <SummaryCard icon="fa-circle-check" label="Completed Stage" value={totals.completed} loading={summaryLoading} />
        <SummaryCard icon="fa-triangle-exclamation" label="Stale" value={totals.stale} caption={`> ${staleDays} days`} loading={summaryLoading} />
        <SummaryCard icon="fa-list-check" label="Avg Progress" value={totals.avg_progress == null ? null : `${totals.avg_progress}%`} loading={summaryLoading} />
      </div>

      {/* ── Error ─────────────────────────────────────────────────────── */}
      {listError && (
        <div className="alert alert--danger" style={{ marginBottom: 'var(--space-4)' }}>
          <i className="fas fa-exclamation-circle" /> {listError}
        </div>
      )}

      {/* ── Table ─────────────────────────────────────────────────────── */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Research projects">
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.875rem' }}>
            <thead>
              <tr style={{ background: 'var(--sidebar-bg)', borderBottom: '2px solid var(--border-color)' }}>
                {headers.map(h => (
                  <th key={h} scope="col" style={{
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
                    {headers.map((header, j) => (
                      <td key={header} style={{ padding: '12px 14px' }}>
                        <div style={{ height: 14, borderRadius: 4, background: 'var(--border-color)', width: j === 1 ? 180 : 70 }} />
                      </td>
                    ))}
                  </tr>
                ))
              )}

              {!listLoading && !listError && rows.length === 0 && (
                <tr>
                  <td colSpan={headers.length} style={{ padding: '48px 20px', textAlign: 'center' }}>
                    <i className="fas fa-search" style={{ fontSize: '2rem', color: 'var(--text-muted)', display: 'block', marginBottom: 12 }} />
                    <div style={{ color: 'var(--text-muted)' }}>No submissions match the current filters.</div>
                  </td>
                </tr>
              )}

              {!listLoading && rows.map((row, index) => {
                const isStale = row.is_stale;
                const researcher = `${row.first_name} ${row.last_name}`;
                const presentationTitle = values.track === 'presentation' ? row.presentation_title : null;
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
                    <td title={`Record ID: ${row.id}`} style={{ padding: '12px 14px', fontFamily: 'monospace', fontSize: '0.78rem', whiteSpace: 'nowrap', color: 'var(--text-muted)' }}>
                      {rowOffset + index + 1}
                    </td>

                    {/* Title + Researcher */}
                    <td style={{ padding: '12px 14px', maxWidth: 320, minWidth: presentationTitle ? 'min(280px, 65vw)' : undefined }}>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.3, marginBottom: 3 }}>
                        {presentationTitle || row.title || <span style={{ fontStyle: 'italic', color: 'var(--text-muted)' }}>Untitled</span>}
                      </div>
                      {presentationTitle && row.title && row.title !== presentationTitle && (
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', marginBottom: 4 }}>
                          {row.submission_type === 'complete_paper' ? 'Complete paper' : 'Submission'}: {row.title}
                        </div>
                      )}
                      {canOpenRecords ? (
                        <Link
                          to={`/faculty/${row.faculty_id}`}
                          style={{ fontSize: '0.78rem', color: 'var(--color-primary)', textDecoration: 'none' }}
                        >
                          {researcher}
                        </Link>
                      ) : <span style={{ fontSize: '0.78rem' }}>{researcher}</span>}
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
                        <StatusBadge kind="stage" status={researchStatusOf(row)} submissionType={row.submission_type} />
                        {isStale && (
                          <span title={`Stale: no movement in ${row.days_in_stage} days`}>
                            <i className="fas fa-exclamation-triangle" style={{ color: '#EF4444', fontSize: '0.78rem' }} />
                          </span>
                        )}
                      </div>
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
                      {isAdmin && <Link className="btn btn--ghost btn--sm" to={`/monitoring/projects/${row.id}`}>Evaluations</Link>}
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

                    <td style={{ padding: '12px 14px', minWidth: 200 }}>
                      <WaysForwardBadges value={row.future_plan_pathways} />
                    </td>

                    {isOfficer && <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                      {row.latest_finding ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                          <FindingBadge result={row.latest_finding} />
                          <FollowUpBadge state={row.follow_up_state} />
                          {row.follow_up_due && ['open', 'overdue'].includes(row.follow_up_state) && (
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Due {formatDate(row.follow_up_due)}</span>
                          )}
                        </div>
                      ) : <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Not evaluated</span>}
                    </td>}

                    {/* Actions */}
                    {canOpenRecords && <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                      <Link
                        to={isOfficer ? `/monitoring/projects/${row.id}` : `/research/${row.id}`}
                        className="btn btn--ghost"
                        style={{ padding: '4px 10px', fontSize: '0.78rem' }}
                        aria-label={`Open submission: ${row.title}`}
                        title="Open submission"
                      >
                        <i className="fas fa-external-link-alt" />
                      </Link>
                    </td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* ── Pagination ───────────────────────────────────────────────── */}
        {/* Same rule as the Research and Verification tables: the footer appears
            past 25 records; page buttons follow whenever the rows outgrow the
            chosen page size (so past 100, even at 100 per page). */}
        {!listLoading && !listError && meta.total > DEFAULT_TABLE_PAGE_SIZE && (
          <Pagination
            meta={{ ...meta, per_page: meta.per_page ?? perPage }}
            onPageChange={setPage}
            pageSizeOptions={TABLE_PAGE_SIZES}
            onPageSizeChange={size => { setPerPage(size); setPage(1); }}
          />
        )}
      </div>
    </div>
  );
}
