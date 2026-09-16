import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import NewSubmissionButton from '../../components/proposals/NewSubmissionButton.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import FilterBar from '../../components/ui/FilterBar.jsx';
import AnalyticsPanel from '../../components/ui/AnalyticsPanel.jsx';
import ListViewBar, { useExport } from '../../components/ui/ListViewBar.jsx';
import { useFilters, useUrlState } from '../../hooks/useFilters.js';
import { useFetch } from '../../hooks/useFetch.js';
import { getInitials, timeAgo, formatBudget, avatarColor, rowNumber } from '../../utils/helpers.js';
import {
  STAGE_FILTER_CHIPS, STAGE_LABELS, QUARTERS, isProposalOverdue, FUNDING_SOURCE_LABELS,
} from '../../utils/constants.js';
import { proposalsApi } from '../../api/proposalsApi';

// The three forward-looking research-potential tags — independent of
// funding already received (FUNDING_SOURCE_LABELS) and independent of
// workflow stage. Keys mirror POTENTIAL_FLAGS in server/domain/proposalFilters.js.
const TAG_FILTERS = [
  { key: 'funding_eligible',              label: 'Funding-eligible',              icon: 'fa-hand-holding-dollar' },
  { key: 'tech_transfer_potential',       label: 'Tech-transfer potential',       icon: 'fa-right-left' },
  { key: 'commercialization_potential',   label: 'Commercialization potential',   icon: 'fa-store' },
];
const TAG_FILTER_MAP = Object.fromEntries(TAG_FILTERS.map(t => [t.key, t]));

const TYPE_LABELS = { proposal: 'Proposals', complete_paper: 'Complete Papers' };
const TYPE_TABS = [{ key: '', label: 'All' }, ...Object.entries(TYPE_LABELS).map(([key, label]) => ({ key, label }))];

// "All" means "every stage that has a chip", not literally every row in the
// table — draft/submitted/revision/approved/rejected were deliberately
// dropped from the chip row, so they stay out of the default view too.
const VISIBLE_STAGE_KEYS = STAGE_FILTER_CHIPS.map(c => c.key).filter(Boolean);

/** The query keys this page filters on — the params of server/domain/proposalFilters.js. */
const FILTER_FIELDS = {
  search: 'text',
  submission_type: 'value',
  stage: 'value',
  tags: 'list',
  cycle_year: 'value',
  quarter: 'value',
  campus: 'list',
  college: 'list',
  department: 'list',
  program: 'list',
  academic_rank: 'list',
  cluster: 'list',
  priority_agenda: 'list',
  socioeconomic_objective: 'list',
  type_of_research: 'list',
  sdg: 'list',
  funding_source: 'list',
  is_ongoing_study: 'value',
  is_published_study: 'value',
  date_from: 'value',
  date_to: 'value',
  budget_min: 'text',
  budget_max: 'text',
};

/** Value → display label, for filter options and analytics bars. */
const LABELS = {
  stage: v => STAGE_LABELS[v] || v,
  submission_type: v => TYPE_LABELS[v] || v,
  funding_source: v => FUNDING_SOURCE_LABELS[v] || v,
};

/** Filter-options rows as FilterBar options, labelled. */
const toOptions = (rows = [], key) => rows.map(r => ({
  value: r.value,
  label: LABELS[key] ? LABELS[key](r.value) : r.value,
  count: r.count,
}));

const ANALYTICS_BREAKDOWNS = [
  { key: 'stage',            title: 'By stage',            label: LABELS.stage },
  { key: 'submission_type',  title: 'By track',            label: LABELS.submission_type },
  { key: 'campus',           title: 'By campus',           hint: 'Presenter campus, else the proponent profile' },
  { key: 'college',          title: 'By college / school', hint: 'Presenter school, else the proponent department' },
  { key: 'program',          title: 'By program',          hint: "The proponent's program" },
  { key: 'academic_rank',    title: 'By academic rank',    hint: "The proponent's rank" },
  { key: 'cluster',          title: 'By research cluster' },
  { key: 'type_of_research', title: 'By type of research' },
  { key: 'funding_source',   title: 'By funding source',   hint: 'Funding already received, per DOST survey', label: LABELS.funding_source },
  { key: 'sdg',              title: 'By SDG',              hint: 'Sustainable Development Goal / URDEA agenda' },
];

/* ── Progress Bar ── */
function ProgressBar({ value }) {
  const pct = Number(value) || 0;
  if (pct === 0) return <span style={{ color: 'var(--text-muted)' }}>—</span>;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div className="progress-bar" style={{ flex: 1, height: 4, minWidth: 60 }}>
        <div className="progress-bar__fill" style={{ width: `${pct}%` }} />
      </div>
      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap' }}>{pct}%</span>
    </div>
  );
}

/* ── Main Component ── */
// mode = 'default' (the /research page) | 'funding_opportunities' (the
// oversight-only /research/funding-opportunities view). Same table,
// pagination and row rendering either way — only the header, default
// filters, and New-Proposal button differ. See FundingOpportunities.jsx.
export default function ProposalList({ mode = 'default' }) {
  const { user } = useAuth();
  const isFundingView = mode === 'funding_opportunities';

  // Filters live in the URL (bookmarkable, back/forward-able). With no stage
  // chosen the list shows the chip stages; the funding view defaults to all tags.
  const filters = useFilters(FILTER_FIELDS, {
    defaults: {
      stage: VISIBLE_STAGE_KEYS.join(','),
      ...(isFundingView ? { tags: TAG_FILTERS.map(t => t.key).join(',') } : {}),
    },
  });
  const { values, params, filterParams } = filters;

  // The view and the trend grouping are page state kept in the URL, not filters.
  const [viewParam, setView] = useUrlState('view', 'list');
  const view = viewParam === 'analytics' ? 'analytics' : 'list';
  const [group, setGroup] = useUrlState('group', 'month', { replace: true });

  const list = useFetch(view === 'list' ? '/proposals' : null, params);
  const analytics = useFetch(view === 'analytics' ? '/proposals/analytics' : null, { ...filterParams, group });
  const { data: options } = useFetch('/proposals/filter-options');

  useEffect(() => { document.title = 'Research | EVSU RMEIMS'; }, []);

  // Live refresh: the server pushes 'rmeims:proposal_updated' (via
  // SocketContext, 'role:monitors' room) whenever any proposal is submitted
  // or changes status. Only admin/coordinator/director sockets join that
  // room server-side, so this only ever fires for those roles — no client
  // gating needed, but the check keeps intent explicit.
  const refetchList = list.refetch;
  const refetchAnalytics = analytics.refetch;
  useEffect(() => {
    if (!['admin', 'coordinator', 'director', 'executive'].includes(user?.role)) return undefined;
    const onProposalUpdated = () => { refetchList(); refetchAnalytics(); };
    window.addEventListener('rmeims:proposal_updated', onProposalUpdated);
    return () => window.removeEventListener('rmeims:proposal_updated', onProposalUpdated);
  }, [user?.role, refetchList, refetchAnalytics]);

  const exporter = useExport(proposalsApi.exportBlob, 'evsu-proposals');

  const proposals = list.data?.data || [];
  const meta = list.data?.meta || {};
  const loading = list.loading;
  const error = list.error || exporter.error;
  const setPage = filters.setPage;

  // Chip counts cover everything the user can see, independent of other filters.
  const stageCounts = options?.stage || [];
  const countOf = (key) => stageCounts
    .filter(r => (key ? r.value === key : VISIBLE_STAGE_KEYS.includes(r.value)))
    .reduce((s, r) => s + r.count, 0);

  const canCreate = !isFundingView && ['admin', 'coordinator', 'faculty'].includes(user?.role);

  // Reporting periods ORME defined, as one-click date ranges.
  const { data: periodData } = useFetch('/reporting-periods');
  const periodPresets = (periodData?.data || []).map(p => ({ label: p.name, from: p.starts_on, to: p.ends_on }));

  // Track, stage and potential tags keep their chip rows below, so they are not repeated here.
  const fields = [
    { key: 'search', type: 'search', placeholder: 'Search title, reference code, presenter or researcher…' },
    { key: 'cycle_year', type: 'select', label: 'Year', allLabel: 'All Years', options: toOptions(options?.cycle_year, 'cycle_year') },
    { key: 'quarter', type: 'select', label: 'Quarter', allLabel: 'All Quarters', options: Object.entries(QUARTERS).map(([value, label]) => ({ value, label })) },
    { key: 'campus', type: 'multi', label: 'Campus', options: toOptions(options?.campus, 'campus') },
    { key: 'college', type: 'multi', label: 'College / School', options: toOptions(options?.college, 'college') },
    { type: 'dateRange', label: 'Submitted', from: 'date_from', to: 'date_to', presets: periodPresets },
    { key: 'department', type: 'multi', label: 'Department', options: toOptions(options?.department, 'department') },
    { key: 'program', type: 'multi', label: 'Program', options: toOptions(options?.program, 'program') },
    { key: 'academic_rank', type: 'multi', label: 'Academic rank', options: toOptions(options?.academic_rank, 'academic_rank') },
    { key: 'cluster', type: 'multi', label: 'Cluster', options: toOptions(options?.cluster, 'cluster') },
    { key: 'priority_agenda', type: 'multi', label: 'Priority Agenda', options: toOptions(options?.priority_agenda, 'priority_agenda') },
    { key: 'socioeconomic_objective', type: 'multi', label: 'Socioeconomic Objective', options: toOptions(options?.socioeconomic_objective, 'socioeconomic_objective') },
    { key: 'type_of_research', type: 'multi', label: 'Type of Research', options: toOptions(options?.type_of_research, 'type_of_research') },
    { key: 'sdg', type: 'multi', label: 'SDG / URDEA Agenda', options: toOptions(options?.sdg, 'sdg') },
    { key: 'funding_source', type: 'multi', label: 'Funding Source', options: toOptions(options?.funding_source, 'funding_source') },
    { key: 'is_ongoing_study', type: 'tristate', label: 'On-going study' },
    { key: 'is_published_study', type: 'tristate', label: 'Published study' },
    { type: 'range', label: 'Budget', min: 'budget_min', max: 'budget_max', prefix: '₱' },
  ];

  // Clicking an analytics bar applies its value as a filter.
  const handleSelect = (field, value) => {
    if (FILTER_FIELDS[field] === 'list') filters.toggle(field, value);
    else filters.set(field, values[field] === value ? '' : value);
  };
  const selected = Object.fromEntries(ANALYTICS_BREAKDOWNS.map(b => {
    const v = values[b.key];
    return [b.key, Array.isArray(v) ? v : (v ? [v] : [])];
  }));

  return (
    <div className="content animate-in">

      {/* ── Page Header ── */}
      <div className="content__header">
        <div>
          <h1 className="content__title">{isFundingView ? 'External Funding Opportunities' : 'Research'}</h1>
          <p className="content__subtitle">
            {isFundingView
              ? 'Proposals flagged as candidates for external funding, tech transfer, or commercialization.'
              : 'Browse and manage all research proposals in the system.'}
          </p>
        </div>
        {canCreate && (
          <div className="content__actions">
            <NewSubmissionButton label="New Proposal" />
          </div>
        )}
      </div>

      {/* ── List / Analytics, and export of the current filters ── */}
      <ListViewBar
        view={view}
        onViewChange={setView}
        formats={['xlsx', 'csv']}
        exporting={exporter.exporting}
        onExport={format => exporter.run(format, filterParams)}
      />

      {/* ── Proposals / Complete Papers tabs ── */}
      <div className="filter-chips" style={{ marginBottom: 'var(--space-3)' }}>
        {TYPE_TABS.map(tab => (
          <button
            key={tab.key}
            className={`filter-chip${values.submission_type === tab.key ? ' filter-chip--active' : ''}`}
            aria-pressed={values.submission_type === tab.key}
            onClick={() => filters.set('submission_type', tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── Search, selects, date and budget ranges ── */}
      <FilterBar fields={fields} filters={filters} primaryCount={6} />

      {/* ── Research Potential tag filters — combine with stage/type/department, don't replace them ── */}
      <div className="filter-chips" style={{ marginBottom: 'var(--space-3)' }}>
        {TAG_FILTERS.map(tag => {
          const isActive = values.tags.includes(tag.key);
          return (
            <button
              key={tag.key}
              className={`filter-chip${isActive ? ' filter-chip--active' : ''}`}
              aria-pressed={isActive}
              onClick={() => filters.toggle('tags', tag.key)}
            >
              <i className={`fas ${tag.icon}`} style={{ marginRight: 6 }} />
              {tag.label}
            </button>
          );
        })}
      </div>

      {/* ── Stage Chips ── */}
      <div className="filter-chips">
        {STAGE_FILTER_CHIPS.map(chip => {
          const isActive = values.stage === chip.key;
          return (
            <button
              key={chip.key}
              className={`filter-chip${isActive ? ' filter-chip--active' : ''}`}
              aria-pressed={isActive}
              onClick={() => filters.set('stage', chip.key)}
            >
              {chip.label}
              <span className="filter-chip__count">{countOf(chip.key)}</span>
            </button>
          );
        })}
      </div>

      {view === 'analytics' ? (
        <AnalyticsPanel
          data={analytics.data}
          loading={analytics.loading}
          error={analytics.error}
          breakdowns={ANALYTICS_BREAKDOWNS}
          selected={selected}
          onSelect={handleSelect}
          onGroupChange={setGroup}
          trendTitle="Submissions filed"
          trendHint="Filed by submission date (creation date for drafts)"
          budgetField="budget"
        />
      ) : (<>

      {/* ── Error ── */}
      {error && <div className="alert alert--danger" style={{ marginBottom: 'var(--space-4)' }}>{error}</div>}

      {/* ── Table Card ── */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-scroll">
          <table className="table" style={{ minWidth: 2000 }}>
            <thead>
              <tr>
                <th rowSpan={2} className="table__rownum table__th--middle" style={{ paddingLeft: 'var(--space-6)' }}>#</th>
                <th rowSpan={2} className="table__th--middle" style={{ minWidth: 260 }}>Title</th>
                <th rowSpan={2} className="table__th--middle" style={{ minWidth: 160 }}>Researcher</th>
                <th rowSpan={2} className="table__th--middle" style={{ minWidth: 160 }}>Department</th>
                <th rowSpan={2} className="table__th--middle" style={{ minWidth: 110 }}>Quarter</th>
                <th colSpan={5} className="table__th--group">
                  <i className="fas fa-bullseye" style={{ marginRight: 6 }} />
                  Sustainable Development Goal
                </th>
                <th rowSpan={2} className="table__th--middle" style={{ minWidth: 150 }}>Stage</th>
                <th rowSpan={2} className="table__th--middle" style={{ minWidth: 130 }}>Progress</th>
                <th rowSpan={2} className="table__th--middle" style={{ minWidth: 110 }}>Budget</th>
                <th rowSpan={2} className="table__th--middle" style={{ minWidth: 90, textAlign: 'center' }}>Actions</th>
              </tr>
              <tr>
                <th className="table__th--sub" style={{ minWidth: 240 }}>Poverty Description</th>
                <th className="table__th--sub" style={{ minWidth: 240 }}>Poverty Indicator</th>
                <th className="table__th--sub" style={{ minWidth: 160 }}>Cluster</th>
                <th className="table__th--sub" style={{ minWidth: 160 }}>Priority Agenda</th>
                <th className="table__th--sub" style={{ minWidth: 180 }}>Socioeconomic Objective</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={14} style={{ padding: 'var(--space-12)', textAlign: 'center' }}>
                    <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
                  </td>
                </tr>
              ) : proposals.length === 0 ? (
                <tr>
                  <td colSpan={14} style={{ padding: 'var(--space-12)', textAlign: 'center', color: 'var(--text-muted)' }}>
                    <i className="fas fa-inbox" style={{ fontSize: '2.5rem', display: 'block', marginBottom: 12, opacity: 0.3 }} />
                    <div style={{ fontWeight: 600, marginBottom: 4 }}>No proposals found</div>
                    <div style={{ fontSize: '0.875rem' }}>
                      {canCreate
                        ? <NewSubmissionButton className="btn btn--primary btn--sm" label="Create First Proposal" style={{ marginTop: 12 }} />
                        : 'No proposals match the current filters.'}
                    </div>
                  </td>
                </tr>
              ) : proposals.map((p, i) => {
                const name = [p.first_name, p.last_name].filter(Boolean).join(' ');
                const initials = getInitials(p.first_name, p.last_name);
                const bgColor = avatarColor(p.first_name + p.last_name);
                const dateStr = p.submitted_at
                  ? timeAgo(p.submitted_at)
                  : 'Not yet submitted';

                return (
                  <tr key={p.id}>
                    {/* Sequential display number — not the database id */}
                    <td className="table__rownum" style={{ paddingLeft: 'var(--space-6)' }}>{rowNumber(i, meta)}</td>

                    {/* Title + date */}
                    <td style={{ paddingTop: 'var(--space-4)', paddingBottom: 'var(--space-4)' }}>
                      <Link
                        to={`/research/${p.id}`}
                        style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'block', fontSize: '0.875rem', lineHeight: 1.4 }}
                      >
                        {p.title?.length > 58 ? p.title.substring(0, 58) + '…' : p.title}
                      </Link>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2, display: 'block' }}>
                        {p.submission_type === 'complete_paper' ? 'Complete Paper' : 'Proposal'} · {dateStr}
                      </span>
                    </td>

                    {/* Researcher avatar + name */}
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        {p.photo ? (
                          <img
                            src={`/uploads/photos/${p.photo}`}
                            alt={name}
                            style={{ width: 34, height: 34, borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                          />
                        ) : (
                          <div style={{
                            width: 34, height: 34, borderRadius: '50%',
                            background: bgColor, color: '#fff',
                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                            fontWeight: 700, fontSize: '0.6875rem', flexShrink: 0,
                            userSelect: 'none',
                          }}>
                            {initials}
                          </div>
                        )}
                        <span style={{ fontWeight: 500, fontSize: '0.875rem' }}>{name}</span>
                      </div>
                    </td>

                    {/* Department */}
                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>{p.department}</td>

                    {/* Quarter */}
                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', whiteSpace: 'nowrap' }}>
                      {p.cycle_year && p.quarter ? `${p.cycle_year} · Q${p.quarter}` : '—'}
                    </td>

                    {/* Sustainable Development Goal: Poverty Description */}
                    <td style={{ minWidth: 240, maxWidth: 320, fontSize: '0.8125rem', lineHeight: 1.45 }}>
                      {p.urdea_agenda && (
                        <div style={{
                          display: 'inline-flex', alignItems: 'center', gap: 4,
                          fontSize: '0.6875rem', fontWeight: 600, padding: '2px 8px',
                          borderRadius: 'var(--radius-full)', background: 'rgba(124, 26, 34, 0.08)',
                          color: 'var(--color-primary)', marginBottom: 4,
                        }}>
                          <i className="fas fa-bullseye" style={{ fontSize: '0.625rem' }} />
                          {p.urdea_agenda}
                        </div>
                      )}
                      <div title={p.urdea_target} style={{ color: 'var(--text-primary)', wordBreak: 'break-word' }}>
                        {p.urdea_target || <span style={{ color: 'var(--text-muted)' }}>—</span>}
                      </div>
                    </td>

                    {/* Poverty Indicator */}
                    <td style={{ minWidth: 240, maxWidth: 320, fontSize: '0.8125rem', lineHeight: 1.45, color: 'var(--text-secondary)' }}>
                      <div title={p.urdea_indicator} style={{ wordBreak: 'break-word' }}>
                        {p.urdea_indicator || <span style={{ color: 'var(--text-muted)' }}>—</span>}
                      </div>
                    </td>

                    {/* Cluster */}
                    <td style={{ minWidth: 160, fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                      {p.research_cluster ? (
                        <span style={{
                          display: 'inline-block',
                          padding: '2px 8px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--bg-body)',
                          border: '1px solid var(--border-color)',
                          fontSize: '0.75rem',
                          fontWeight: 500,
                        }}>
                          {p.research_cluster}
                        </span>
                      ) : <span style={{ color: 'var(--text-muted)' }}>—</span>}
                    </td>

                    {/* Priority Agenda */}
                    <td style={{ minWidth: 160, fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                      <div title={p.priority_agenda} style={{ wordBreak: 'break-word' }}>
                        {p.priority_agenda || <span style={{ color: 'var(--text-muted)' }}>—</span>}
                      </div>
                    </td>

                    {/* Socioeconomic Objective */}
                    <td style={{ minWidth: 180, fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                      <div title={p.socioeconomic_objective} style={{ wordBreak: 'break-word' }}>
                        {p.socioeconomic_objective || <span style={{ color: 'var(--text-muted)' }}>—</span>}
                      </div>
                    </td>

                    {/* Stage */}
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <StatusBadge kind="stage" status={p.stage} submissionType={p.submission_type} />
                        {isProposalOverdue(p) && (
                          <span style={{
                            display: 'inline-flex', alignItems: 'center', gap: 4,
                            fontSize: 'var(--text-xs)', fontWeight: 700,
                            padding: '2px 8px', borderRadius: 'var(--radius-full)',
                            background: 'var(--color-danger-light)',
                            color: 'var(--color-danger)',
                            border: '1px solid rgba(184,80,80,0.3)',
                          }}>
                            <i className="fas fa-clock" />
                            Overdue
                          </span>
                        )}
                        {TAG_FILTERS.filter(tag => !!p[tag.key]).map(tag => (
                          <span key={tag.key} title={TAG_FILTER_MAP[tag.key].label} style={{
                            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
                            width: 22, height: 22, borderRadius: 'var(--radius-full)',
                            background: 'var(--color-primary-light)',
                            color: 'var(--color-primary)',
                            border: '1px solid var(--border-color)',
                            fontSize: '0.65rem',
                          }}>
                            <i className={`fas ${tag.icon}`} />
                          </span>
                        ))}
                      </div>
                    </td>

                    {/* Progress bar */}
                    <td style={{ minWidth: 120 }}><ProgressBar value={p.progress_percent} /></td>

                    {/* Budget */}
                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', whiteSpace: 'nowrap' }}>
                      {formatBudget(p.budget)}
                    </td>

                    {/* Actions */}
                    <td>
                      <div style={{ display: 'flex', gap: 4, justifyContent: 'center' }}>
                        <Link
                          to={`/research/${p.id}`}
                          className="btn btn--ghost btn--icon btn--sm"
                          title="View proposal"
                        >
                          <i className="fas fa-eye" />
                        </Link>
                        {(user?.role === 'admin' || user?.role === 'coordinator' ||
                          (user?.role === 'faculty' && ['draft', 'revision'].includes(p.status))) && (
                            <Link
                              to={`/research/${p.id}/edit`}
                              className="btn btn--ghost btn--icon btn--sm"
                              title="Edit proposal"
                            >
                              <i className="fas fa-pencil" />
                            </Link>
                          )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {!loading && meta.last_page > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'var(--space-4) var(--space-6)', borderTop: '1px solid var(--border-color)' }}>
            <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
              Showing {((meta.page - 1) * meta.per_page) + 1}–{Math.min(meta.page * meta.per_page, meta.total)} of {meta.total}
            </span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                className="btn btn--ghost btn--sm"
                disabled={meta.page <= 1}
                onClick={() => setPage(meta.page - 1)}
              ><i className="fas fa-chevron-left" /></button>
              {Array.from({ length: meta.last_page }, (_, i) => i + 1)
                .filter(n => n === 1 || n === meta.last_page || Math.abs(n - meta.page) <= 1)
                .reduce((acc, n, i, arr) => {
                  if (i > 0 && n - arr[i - 1] > 1) acc.push('…');
                  acc.push(n); return acc;
                }, [])
                .map((n, i) =>
                  n === '…' ? <span key={`e${i}`} style={{ padding: '4px 6px', color: 'var(--text-muted)' }}>…</span>
                    : <button key={n} className={`btn btn--sm ${n === meta.page ? 'btn--primary' : 'btn--ghost'}`} onClick={() => setPage(n)}>{n}</button>
                )}
              <button
                className="btn btn--ghost btn--sm"
                disabled={meta.page >= meta.last_page}
                onClick={() => setPage(meta.page + 1)}
              ><i className="fas fa-chevron-right" /></button>
            </div>
          </div>
        )}
      </div>
      </>)}
    </div>
  );
}
