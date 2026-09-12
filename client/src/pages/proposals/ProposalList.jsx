import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import NewSubmissionButton from '../../components/proposals/NewSubmissionButton.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import DateRangeFilter from '../../components/ui/DateRangeFilter.jsx';
import { getInitials, timeAgo, formatBudget, avatarColor, rowNumber } from '../../utils/helpers.js';
import { STAGE_FILTER_CHIPS, QUARTERS, isProposalOverdue, FUNDING_SOURCE_LABELS } from '../../utils/constants.js';
import { proposalsApi } from '../../api/proposalsApi';

// The three forward-looking research-potential tags — independent of
// funding already received (FUNDING_SOURCE_LABELS) and independent of
// workflow stage. Keys mirror server/services/proposalService.js TAG_COLUMNS.
const TAG_FILTERS = [
  { key: 'funding_eligible',              label: 'Funding-eligible',              icon: 'fa-hand-holding-dollar' },
  { key: 'tech_transfer_potential',       label: 'Tech-transfer potential',       icon: 'fa-right-left' },
  { key: 'commercialization_potential',   label: 'Commercialization potential',   icon: 'fa-store' },
];
const TAG_FILTER_MAP = Object.fromEntries(TAG_FILTERS.map(t => [t.key, t]));

const TYPE_TABS = [
  { key: '',                label: 'All' },
  { key: 'proposal',        label: 'Proposals' },
  { key: 'complete_paper',  label: 'Complete Papers' },
];

const currentYear = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: 5 }, (_, i) => currentYear - i);

// "All" means "every stage that has a chip", not literally every row in the
// table — draft/submitted/revision/approved/rejected were deliberately
// dropped from the chip row, so they stay out of the default view too.
const VISIBLE_STAGE_KEYS = STAGE_FILTER_CHIPS.map(c => c.key).filter(Boolean);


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
  const navigate = useNavigate();
  const isFundingView = mode === 'funding_opportunities';

  const [search, setSearch] = useState('');
  const [stage, setStage] = useState('');
  const [department, setDepartment] = useState('');
  const [college, setCollege] = useState('');
  const [submissionType, setSubmissionType] = useState('');
  const [cycleYear, setCycleYear] = useState('');
  const [quarter, setQuarter] = useState('');
  const [fundingSource, setFundingSource] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [tags, setTags] = useState(() => (isFundingView ? TAG_FILTERS.map(t => t.key) : []));
  const [page, setPage] = useState(1);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Debounced search
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  const fetchProposals = useCallback(() => {
    setLoading(true); setError('');
    const params = new URLSearchParams({ page });
    params.set('stage', stage || VISIBLE_STAGE_KEYS.join(','));
    if (debouncedSearch) params.set('search', debouncedSearch);
    if (department) params.set('department', department);
    if (college) params.set('college', college);
    if (submissionType) params.set('submission_type', submissionType);
    if (cycleYear) params.set('cycle_year', cycleYear);
    if (quarter) params.set('quarter', quarter);
    if (fundingSource) params.set('funding_source', fundingSource);
    if (dateFrom) params.set('date_from', dateFrom);
    if (dateTo) params.set('date_to', dateTo);
    if (tags.length) params.set('tags', tags.join(','));

    proposalsApi.list(Object.fromEntries(params))
      .then(r => setData(r.data))
      .catch(e => setError(e.response?.data?.error || 'Failed to load proposals.'))
      .finally(() => setLoading(false));
  }, [page, stage, debouncedSearch, department, college, submissionType, cycleYear, quarter, fundingSource, dateFrom, dateTo, tags]);

  useEffect(() => { fetchProposals(); }, [fetchProposals]);
  useEffect(() => { document.title = 'Research | EVSU RMEIMS'; }, []);

  // Live refresh: the server pushes 'rmeims:proposal_updated' (via
  // SocketContext, 'role:monitors' room) whenever any proposal is submitted
  // or changes status. Only admin/coordinator/director sockets join that
  // room server-side, so this only ever fires for those roles — no client
  // gating needed, but the check keeps intent explicit.
  useEffect(() => {
    if (!['admin', 'coordinator', 'director'].includes(user?.role)) return;
    const onProposalUpdated = () => fetchProposals();
    window.addEventListener('rmeims:proposal_updated', onProposalUpdated);
    return () => window.removeEventListener('rmeims:proposal_updated', onProposalUpdated);
  }, [user?.role, fetchProposals]);

  const proposals = data?.data || [];
  const meta = data?.meta || {};
  const stageCounts = data?.stage_counts || [];
  const departments = data?.departments || [];
  const colleges = data?.colleges || [];

  // "All" sums only the stages that actually have a chip, matching what
  // fetchProposals actually requests when no chip is selected.
  const totalCount = stageCounts
    .filter(r => VISIBLE_STAGE_KEYS.includes(r.stage))
    .reduce((s, r) => s + Number(r.cnt), 0);
  const countOf = (key) => {
    if (!key) return totalCount;
    return Number(stageCounts.find(r => r.stage === key)?.cnt) || 0;
  };

  const canCreate = !isFundingView && ['admin', 'coordinator', 'faculty'].includes(user?.role);

  const handleChip = (key) => { setStage(key); setPage(1); };
  const handleDept = (e) => { setDepartment(e.target.value); setPage(1); };
  const handleCollege = (e) => { setCollege(e.target.value); setPage(1); };
  const handleStageFilter = (e) => { setStage(e.target.value); setPage(1); };
  const handleTypeTab = (key) => { setSubmissionType(key); setPage(1); };
  const handleYear = (e) => { setCycleYear(e.target.value); setPage(1); };
  const handleQuarter = (e) => { setQuarter(e.target.value); setPage(1); };
  const handleFundingSource = (e) => { setFundingSource(e.target.value); setPage(1); };
  const handleDateFrom = (v) => { setDateFrom(v); setPage(1); };
  const handleDateTo = (v) => { setDateTo(v); setPage(1); };
  const handleTagToggle = (key) => {
    setTags(prev => prev.includes(key) ? prev.filter(t => t !== key) : [...prev, key]);
    setPage(1);
  };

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

      {/* ── Proposals / Complete Papers tabs ── */}
      <div className="filter-chips" style={{ marginBottom: 'var(--space-3)' }}>
        {TYPE_TABS.map(tab => (
          <button
            key={tab.key}
            className={`filter-chip${submissionType === tab.key ? ' filter-chip--active' : ''}`}
            aria-pressed={submissionType === tab.key}
            onClick={() => handleTypeTab(tab.key)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── Search + Dropdowns ── */}
      <div className="cluster" style={{ marginBottom: 'var(--space-4)' }}>
        {/* Search */}
        <div className="cluster__grow" style={{ flexBasis: '16rem', position: 'relative' }}>
          <i className="fas fa-search" style={{
            position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)',
            color: 'var(--text-muted)', fontSize: '0.85rem', pointerEvents: 'none'
          }} />
          <input
            type="text"
            className="form-input"
            placeholder="Search proposals..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
            style={{ paddingLeft: 38 }}
          />
        </div>

        {/* Stage dropdown */}
        <div className="cluster__grow" style={{ flexBasis: '10.5rem', position: 'relative' }}>
          <select
            className="form-input"
            value={stage}
            onChange={handleStageFilter}
            style={{ paddingRight: 36, minWidth: 170, appearance: 'none', cursor: 'pointer' }}
          >
            <option value="">All Stages</option>
            {STAGE_FILTER_CHIPS.filter(c => c.key).map(c => (
              <option key={c.key} value={c.key}>{c.label}</option>
            ))}
          </select>
          <i className="fas fa-chevron-down" style={{
            position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
            color: 'var(--text-muted)', fontSize: '0.7rem', pointerEvents: 'none'
          }} />
        </div>

        {/* Year dropdown */}
        <div style={{ position: 'relative' }}>
          <select
            className="form-input"
            value={cycleYear}
            onChange={handleYear}
            style={{ paddingRight: 36, minWidth: 110, appearance: 'none', cursor: 'pointer' }}
          >
            <option value="">All Years</option>
            {YEAR_OPTIONS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
          <i className="fas fa-chevron-down" style={{
            position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
            color: 'var(--text-muted)', fontSize: '0.7rem', pointerEvents: 'none'
          }} />
        </div>

        {/* Quarter dropdown */}
        <div style={{ position: 'relative' }}>
          <select
            className="form-input"
            value={quarter}
            onChange={handleQuarter}
            style={{ paddingRight: 36, minWidth: 150, appearance: 'none', cursor: 'pointer' }}
          >
            <option value="">All Quarters</option>
            {Object.entries(QUARTERS).map(([q, label]) => <option key={q} value={q}>{label}</option>)}
          </select>
          <i className="fas fa-chevron-down" style={{
            position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
            color: 'var(--text-muted)', fontSize: '0.7rem', pointerEvents: 'none'
          }} />
        </div>

        {/* School dropdown — the college a department rolls up to */}
        <div style={{ position: 'relative' }}>
          <select
            className="form-input"
            value={college}
            onChange={handleCollege}
            style={{ paddingRight: 36, minWidth: 180, appearance: 'none', cursor: 'pointer' }}
          >
            <option value="">All Schools</option>
            {colleges.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
          <i className="fas fa-chevron-down" style={{
            position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
            color: 'var(--text-muted)', fontSize: '0.7rem', pointerEvents: 'none'
          }} />
        </div>

        {/* Department dropdown */}
        <div style={{ position: 'relative' }}>
          <select
            className="form-input"
            value={department}
            onChange={handleDept}
            style={{ paddingRight: 36, minWidth: 180, appearance: 'none', cursor: 'pointer' }}
          >
            <option value="">All Departments</option>
            {departments.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
          <i className="fas fa-chevron-down" style={{
            position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
            color: 'var(--text-muted)', fontSize: '0.7rem', pointerEvents: 'none'
          }} />
        </div>

        {/* Funding source dropdown — funding already received, per DOST Survey */}
        <div style={{ position: 'relative' }}>
          <select
            className="form-input"
            value={fundingSource}
            onChange={handleFundingSource}
            style={{ paddingRight: 36, minWidth: 190, appearance: 'none', cursor: 'pointer' }}
          >
            <option value="">All Funding Sources</option>
            {Object.entries(FUNDING_SOURCE_LABELS).map(([key, label]) => (
              <option key={key} value={key}>{label}</option>
            ))}
          </select>
          <i className="fas fa-chevron-down" style={{
            position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
            color: 'var(--text-muted)', fontSize: '0.7rem', pointerEvents: 'none'
          }} />
        </div>

        {/* Submission date range — last in the same row as the dropdowns */}
        <DateRangeFilter
          from={dateFrom}
          to={dateTo}
          onFromChange={handleDateFrom}
          onToChange={handleDateTo}
          label="Submitted"
        />
      </div>

      {/* ── Research Potential tag filters — combine with stage/type/department, don't replace them ── */}
      <div className="filter-chips" style={{ marginBottom: 'var(--space-3)' }}>
        {TAG_FILTERS.map(tag => {
          const isActive = tags.includes(tag.key);
          return (
            <button
              key={tag.key}
              className={`filter-chip${isActive ? ' filter-chip--active' : ''}`}
              aria-pressed={isActive}
              onClick={() => handleTagToggle(tag.key)}
            >
              <i className={`fas ${tag.icon}`} style={{ marginRight: 6 }} />
              {tag.label}
            </button>
          );
        })}
      </div>

      {/* ── Filter Chips ── */}
      <div className="filter-chips">
        {STAGE_FILTER_CHIPS.map(chip => {
          const count = countOf(chip.key);
          const isActive = stage === chip.key;
          return (
            <button
              key={chip.key}
              className={`filter-chip${isActive ? ' filter-chip--active' : ''}`}
              aria-pressed={isActive}
              onClick={() => handleChip(chip.key)}
            >
              {chip.label}
              <span className="filter-chip__count">{count}</span>
            </button>
          );
        })}
      </div>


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
                        <StatusBadge status={p.stage} />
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
                onClick={() => setPage(p => p - 1)}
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
                onClick={() => setPage(p => p + 1)}
              ><i className="fas fa-chevron-right" /></button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
