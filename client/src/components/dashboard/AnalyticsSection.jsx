import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  CHART_SERIES, STAGE_LABELS,
  PUBLICATION_INDEX_TYPES, PUBLICATION_INDEX_COLORS, parseIndexTypes,
} from '../../utils/constants.js';
import { getInitials, avatarColor, truncate } from '../../utils/helpers.js';
import { Panel, EmptyNote } from '../ui/Panel.jsx';
import { FEATURES } from '../../config/features.js';
import ResearchTrackDropdown, { TRACK_OPTIONS } from '../ui/ResearchTrackDropdown.jsx';
import QuarterYearFilter from '../ui/QuarterYearFilter.jsx';
import DateRangeFilter from '../ui/DateRangeFilter.jsx';

function formatPubDate(dateStr) {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return String(dateStr);
  }
}

/**
 * Peso amounts for analytics. Unlike helpers.formatBudget this renders a real
 * zero instead of an em-dash — "₱0 of ₱985,000" is the informative reading of
 * an untouched budget, "— of ₱985,000" is not.
 */
function peso(v) {
  return '₱' + Number(v || 0).toLocaleString();
}

/** Longest list any attention group shows before collapsing into a count. */
const ATTENTION_LIMIT = 3;

/* ── Metrics strip ─────────────────────────────────────────────────────── */

/**
 * One card of headline figures rather than a second row of stat cards. The
 * dashboard already opens with four stat cards; repeating that treatment made
 * the page read as two competing summaries.
 */
function MetricsStrip({ kpis }) {
  const metrics = [
    {
      label: 'Approval Rate',
      value: `${kpis.approval_rate ?? 0}%`,
      caption: `${kpis.decided_proposals ?? 0} decided`,
    },
    {
      label: 'Avg. Decision',
      value: kpis.avg_decision_days === null || kpis.avg_decision_days === undefined
        ? '—'
        : `${kpis.avg_decision_days}d`,
      caption: 'Submission to approval',
    },
    FEATURES.budget && {
      label: 'Budget Used',
      value: `${kpis.budget_utilization ?? 0}%`,
      caption: `${peso(kpis.budget_spent)} of ${peso(kpis.budget_allocated)}`,
    },
    {
      label: 'Participation',
      value: `${kpis.participation_rate ?? 0}%`,
      caption: `${kpis.active_faculty ?? 0} of ${kpis.total_faculty ?? 0} faculty`,
    },
    {
      label: 'Publications',
      value: kpis.publications ?? 0,
      caption: 'Recorded this year',
    },
    {
      label: 'Disseminations',
      value: kpis.disseminations ?? 0,
      caption: 'Recorded this year',
    },
  ].filter(Boolean);

  return (
    <div className="card metrics-strip">
      {metrics.map(m => (
        <div key={m.label} className="metric">
          <span className="metric__label">{m.label}</span>
          <span className="metric__value">{m.value}</span>
          <span className="metric__caption">{m.caption}</span>
        </div>
      ))}
    </div>
  );
}

/* ── Panels ────────────────────────────────────────────────────────────── */

function PipelinePanel({ steps }) {
  const hasData = steps.some(s => s.count > 0);
  return (
    <Panel title="Review Pipeline" hint="How far proposals get, and where they drop off">
      {!hasData ? (
        <EmptyNote>No proposals have entered the pipeline yet.</EmptyNote>
      ) : (
        <div className="funnel">
          {steps.map((s) => (
            <div key={s.key} className="funnel__row">
              <span className="funnel__label">{s.label}</span>
              <div className="funnel__track">
                <div
                  className="funnel__fill"
                  style={{ width: `${s.width}%` }}
                  title={`${s.label}: ${s.count} proposal${s.count === 1 ? '' : 's'}`}
                />
              </div>
              <span className="funnel__value">{s.count}</span>
              <span className="funnel__delta">{s.dropoff === null ? '' : `${s.dropoff}%`}</span>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function AttentionPanel({ attention, count, threshold }) {
  const groups = [
    {
      key: 'stalled',
      icon: 'fa-hourglass-half',
      tone: 'var(--color-danger)',
      label: `Stalled over ${threshold} days`,
      items: attention.stalled.map(s => ({
        id: `p${s.id}`,
        to: `/research/${s.id}`,
        title: s.title,
        meta: `${s.instructor} · ${STAGE_LABELS[s.stage] || s.stage}`,
        badge: `${s.days_pending}d`,
      })),
    },
    {
      key: 'milestones',
      icon: 'fa-flag',
      tone: 'var(--color-warning)',
      label: 'Overdue milestones',
      to: '/progress',
      items: attention.overdue_milestones.map(m => ({
        id: `m${m.id}`,
        to: `/research/${m.proposal_id}`,
        title: m.title,
        meta: m.proposal_title,
        badge: `${m.days_overdue}d`,
      })),
    },
    {
      key: 'ethics',
      icon: 'fa-scale-balanced',
      tone: 'var(--color-accent)',
      label: 'Ethics awaiting decision',
      to: '/ethics',
      items: !FEATURES.ethics ? [] : attention.ethics_pending.map(e => ({
        id: `e${e.id}`,
        to: `/research/${e.proposal_id}`,
        title: e.protocol_number || 'Protocol pending number',
        meta: e.proposal_title,
        badge: e.days_waiting === null ? '—' : `${e.days_waiting}d`,
      })),
    },
  ].filter(g => g.items.length > 0);

  return (
    <Panel
      title="Needs Attention"
      hint={count > 0 ? `${count} item${count === 1 ? '' : 's'} past their expected turnaround` : undefined}
    >
      {groups.length === 0 ? (
        <EmptyNote icon="fa-circle-check">Nothing is overdue — the pipeline is clear.</EmptyNote>
      ) : (
        <div className="attention">
          {groups.map(g => {
            const shown  = g.items.slice(0, ATTENTION_LIMIT);
            const hidden = g.items.length - shown.length;
            return (
              <div key={g.key} className="attention__group">
                <div className="attention__group-head">
                  <i className={`fas ${g.icon}`} style={{ color: g.tone }} aria-hidden="true" />
                  {g.label}
                  <span className="attention__count">{g.items.length}</span>
                </div>
                {shown.map(item => (
                  <Link key={item.id} to={item.to} className="attention__item">
                    <span className="attention__item-text">
                      <strong>{truncate(item.title, 44)}</strong>
                      <span>{truncate(item.meta, 50)}</span>
                    </span>
                    <span className="attention__badge" style={{ color: g.tone }}>{item.badge}</span>
                  </Link>
                ))}
                {hidden > 0 ? (
                  <Link to={g.to || '/research'} className="attention__more">
                    {hidden} more
                  </Link>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

function BudgetPanel({ rows, allocated, spent, utilization }) {
  return (
    <Panel
      title="Budget Utilization"
      hint={`${peso(spent)} of ${peso(allocated)} released (${utilization}%)`}
      action={(
        <Link to="/budget" className="btn btn--ghost btn--sm">
          Manage <i className="fas fa-arrow-right" style={{ fontSize: '0.75rem' }} />
        </Link>
      )}
    >
      {rows.length === 0 ? <EmptyNote>No budget lines have been recorded.</EmptyNote> : (
        <div className="budget-bars">
          {rows.map(c => (
            <div key={c.category} className="budget-bars__row">
              <div className="budget-bars__head">
                <span>{c.category}</span>
                <span className="budget-bars__amount">
                  {peso(c.spent)} <span>of {peso(c.allocated)}</span>
                </span>
              </div>
              <div className="meter" title={`${c.category}: ${c.utilization}% utilised`}>
                <div
                  className="meter__fill"
                  style={{
                    width: `${c.spentWidth}%`,
                    background: c.utilization >= 90 ? 'var(--color-warning)' : CHART_SERIES.success,
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}

function ResearchersPanel({ rows }) {
  return (
    <Panel
      title="Most Active Researchers"
      hint="Ranked by completed studies, then proposals and publications"
    >
      {rows.length === 0 ? <EmptyNote>No research output recorded yet.</EmptyNote> : (
        <div className="rank-list">
          {rows.map((r, i) => {
            const name = [r.first_name, r.last_name].filter(Boolean).join(' ');
            return (
              <div key={r.id} className="rank-list__row">
                <span className="rank-list__pos">{i + 1}</span>
                {r.photo ? (
                  <img
                    src={`/uploads/photos/${r.photo}`}
                    alt={name}
                    className="table__user-avatar"
                    style={{ objectFit: 'cover' }}
                  />
                ) : (
                  <div
                    className="table__user-avatar table__user-avatar--placeholder"
                    style={{ background: avatarColor(name), color: '#fff', fontWeight: 700, fontSize: '0.6875rem' }}
                  >
                    {getInitials(r.first_name, r.last_name)}
                  </div>
                )}
                <span className="rank-list__text">
                  <strong>{name}</strong>
                  <span>{r.department}</span>
                </span>
                <span className="rank-list__stats">
                  <span title="Completed studies"><i className="fas fa-flag-checkered" /> {r.completed}</span>
                  <span title="Proposals"><i className="fas fa-file-alt" /> {r.proposals}</span>
                  <span title="Publications"><i className="fas fa-book" /> {r.publications}</span>
                </span>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

function DepartmentPanel({ rows }) {
  return (
    <Panel title="Department Output" hint="Proposals taken on versus research actually completed">
      <div className="chart-legend">
        {[['Proposals', CHART_SERIES.primary], ['Completed', CHART_SERIES.success]].map(([label, color]) => (
          <span key={label} className="chart-legend__item">
            <span className="chart-legend__swatch" style={{ background: color }} />
            {label}
          </span>
        ))}
      </div>
      <div className="dept-chart">
        {rows.map(d => (
          <div key={d.id} className="dept-chart__row">
            <span className="dept-chart__label" title={d.name}>{d.code || d.name}</span>
            <div className="dept-chart__bars">
              <div
                className="dept-chart__bar"
                style={{ width: `${d.proposalWidth}%`, background: CHART_SERIES.primary }}
                title={`${d.name}: ${d.proposals} proposals`}
              />
              <div
                className="dept-chart__bar"
                style={{ width: `${d.completedWidth}%`, background: CHART_SERIES.success }}
                title={`${d.name}: ${d.completed} completed`}
              />
            </div>
            <span className="dept-chart__value">
              {d.proposals}<span className="dept-chart__value-sep">/</span>{d.completed}
            </span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function ReviewActivityPanel({ rows }) {
  return (
    <Panel title="Reviewer Activity" hint="Decisions recorded in the last 90 days">
      <div className="rank-list">
        {rows.map(r => (
          <div key={r.id} className="rank-list__row">
            <span className="rank-list__text">
              <strong>{r.name}</strong>
              <span>{r.decisions} decision{r.decisions === 1 ? '' : 's'}</span>
            </span>
            <span className="rank-list__stats">
              <span title="Approved" style={{ color: 'var(--color-success)' }}><i className="fas fa-check" /> {r.approvals}</span>
              <span title="Revisions requested" style={{ color: 'var(--color-warning)' }}><i className="fas fa-rotate-left" /> {r.revisions}</span>
            </span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

function MidYearPublicationsPanel({ data, year }) {
  const currentYear = year || new Date().getFullYear();
  const [track, setTrack] = useState('publication');
  const [selectedYear, setSelectedYear] = useState(String(currentYear));
  const [selectedQuarter, setSelectedQuarter] = useState('all');
  const [dateFrom, setDateFrom] = useState(`${currentYear}-01-01`);
  const [dateTo, setDateTo] = useState(`${currentYear}-06-30`);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [expandedFacultyId, setExpandedFacultyId] = useState(null);

  const {
    period_label = `January – June ${selectedYear}`,
    faculty = [],
  } = data || {};

  const handleQuarterChange = (q) => {
    setSelectedQuarter(q);
    const y = selectedYear && selectedYear !== 'all' ? selectedYear : currentYear;
    if (q === '1') {
      setDateFrom(`${y}-01-01`);
      setDateTo(`${y}-03-31`);
    } else if (q === '2') {
      setDateFrom(`${y}-04-01`);
      setDateTo(`${y}-06-30`);
    } else if (q === '3') {
      setDateFrom(`${y}-07-01`);
      setDateTo(`${y}-09-30`);
    } else if (q === '4') {
      setDateFrom(`${y}-10-01`);
      setDateTo(`${y}-12-31`);
    } else if (q === 'all') {
      setDateFrom(`${y}-01-01`);
      setDateTo(`${y}-06-30`);
    }
  };

  const handleYearChange = (y) => {
    setSelectedYear(y);
    const yr = y && y !== 'all' ? y : currentYear;
    if (dateFrom) setDateFrom(`${yr}-${dateFrom.slice(5)}`);
    if (dateTo) setDateTo(`${yr}-${dateTo.slice(5)}`);
  };

  const handleFromChange = (val) => {
    setDateFrom(val);
  };

  const handleToChange = (val) => {
    setDateTo(val);
  };

  // Filter faculty and their publications according to selected track, dates, search, and status
  const filteredFaculty = useMemo(() => {
    if (track !== 'publication' && track !== 'all') {
      return [];
    }

    return faculty.map(f => {
      const matchingPubs = (f.publications || []).filter(p => {
        const pDate = p.publication_date || p.effective_date;
        if (dateFrom && pDate) {
          const dStr = typeof pDate === 'string' ? pDate.slice(0, 10) : new Date(pDate).toISOString().slice(0, 10);
          if (dStr < dateFrom) return false;
        }
        if (dateTo && pDate) {
          const dStr = typeof pDate === 'string' ? pDate.slice(0, 10) : new Date(pDate).toISOString().slice(0, 10);
          if (dStr > dateTo) return false;
        }
        return true;
      });

      if (matchingPubs.length === 0) return null;

      const vCount = matchingPubs.filter(p => p.verification_status === 'verified').length;
      const pCount = matchingPubs.filter(p => p.verification_status !== 'verified').length;

      if (statusFilter === 'verified' && vCount === 0) return null;
      if (statusFilter === 'for_verification' && pCount === 0) return null;

      if (search.trim()) {
        const q = search.toLowerCase();
        const matchesName = f.name?.toLowerCase().includes(q);
        const matchesDept = f.department?.toLowerCase().includes(q) || f.department_code?.toLowerCase().includes(q);
        const matchesCampus = f.campus?.toLowerCase().includes(q);
        const matchesTitle = matchingPubs.some(p =>
          p.title?.toLowerCase().includes(q) ||
          p.journal_name?.toLowerCase().includes(q) ||
          p.publisher?.toLowerCase().includes(q)
        );
        if (!matchesName && !matchesDept && !matchesCampus && !matchesTitle) return null;
      }

      return {
        ...f,
        publications: matchingPubs,
        publication_count: matchingPubs.length,
        verified_count: vCount,
        pending_count: pCount,
      };
    }).filter(Boolean);
  }, [faculty, track, dateFrom, dateTo, statusFilter, search]);

  const summaryTotalPubs = useMemo(() => {
    return filteredFaculty.reduce((acc, f) => acc + f.publication_count, 0);
  }, [filteredFaculty]);

  const summaryVerified = useMemo(() => {
    return filteredFaculty.reduce((acc, f) => acc + f.verified_count, 0);
  }, [filteredFaculty]);

  const summaryPending = useMemo(() => {
    return filteredFaculty.reduce((acc, f) => acc + f.pending_count, 0);
  }, [filteredFaculty]);

  const toggleExpand = (id) => {
    setExpandedFacultyId(prev => (prev === id ? null : id));
  };

  const selectedTrackObj = TRACK_OPTIONS.find(t => t.key === track) || TRACK_OPTIONS[0];

  return (
    <Panel
      title={
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span>Faculty Research Output</span>
          <span style={{ fontSize: '0.8125rem', fontWeight: 500, color: 'var(--text-muted)' }}>
            ({track === 'publication' ? 'Publications' : selectedTrackObj.label} · {dateFrom && dateTo ? `${dateFrom} to ${dateTo}` : (period_label || 'January – June')})
          </span>
        </div>
      }
      hint="Filter by output pathway, quarter/year, and date range to view faculty publications and research productivity."
      action={(
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span
            style={{
              background: 'var(--color-primary-light)',
              color: 'var(--color-primary)',
              fontWeight: 700,
              fontSize: '0.75rem',
              padding: '3px 10px',
              borderRadius: 999,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <i className="fas fa-users" />
            {filteredFaculty.length} Faculty
          </span>
          <span
            style={{
              background: 'var(--color-success-light)',
              color: 'var(--color-success)',
              fontWeight: 700,
              fontSize: '0.75rem',
              padding: '3px 10px',
              borderRadius: 999,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <i className="fas fa-book" />
            {summaryTotalPubs} {summaryTotalPubs === 1 ? 'Publication' : 'Publications'}
          </span>
          <Link to="/reports" className="btn btn--ghost btn--sm" style={{ fontSize: '0.75rem', gap: 4 }}>
            Full Report <i className="fas fa-arrow-right" style={{ fontSize: '0.7rem' }} />
          </Link>
        </div>
      )}
    >
      {/* Existing Filtering cluster: Output Pathway (Publication) + Quarter/Year + Date Range */}
      <div className="cluster" style={{
        display: 'flex',
        alignItems: 'center',
        gap: 'var(--space-3)',
        flexWrap: 'wrap',
        marginBottom: 'var(--space-4)',
        paddingBottom: 'var(--space-3)',
        borderBottom: '1px solid var(--border-color-subtle)',
      }}>
        <ResearchTrackDropdown
          value={track}
          onChange={setTrack}
        />

        <QuarterYearFilter
          year={selectedYear}
          onYearChange={handleYearChange}
          quarter={selectedQuarter}
          onQuarterChange={handleQuarterChange}
        />

        <DateRangeFilter
          from={dateFrom}
          to={dateTo}
          onFromChange={handleFromChange}
          onToChange={handleToChange}
          label="Date"
        />

        {/* Search */}
        <div style={{ position: 'relative', minWidth: 200, flex: 1, maxWidth: 300 }}>
          <i
            className="fas fa-search"
            style={{
              position: 'absolute',
              left: 10,
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted)',
              fontSize: '0.8rem',
            }}
          />
          <input
            type="text"
            className="input input--sm"
            placeholder="Search faculty, department, paper…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ paddingLeft: 28, width: '100%', fontSize: '0.8rem' }}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              style={{
                position: 'absolute',
                right: 8,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: 'var(--text-muted)',
                fontSize: '0.75rem',
              }}
            >
              <i className="fas fa-times" />
            </button>
          )}
        </div>

        {/* Status Filter Pills */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginLeft: 'auto' }}>
          {[
            { id: 'all', label: `All (${filteredFaculty.length})` },
            { id: 'verified', label: `Verified (${summaryVerified})` },
            { id: 'for_verification', label: `Pending (${summaryPending})` },
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`btn btn--sm ${statusFilter === tab.id ? 'btn--primary' : 'btn--ghost'}`}
              style={{
                fontSize: '0.72rem',
                padding: '3px 9px',
                borderRadius: 20,
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Content: List of Faculty or Empty Note */}
      {filteredFaculty.length === 0 ? (
        <EmptyNote icon="fa-book-open">
          {track !== 'publication' && track !== 'all'
            ? `Currently viewing translation pathway: "${selectedTrackObj.label}". Switch dropdown back to "Published" to see faculty publications from January to June.`
            : `No faculty publications recorded for ${dateFrom && dateTo ? `${dateFrom} to ${dateTo}` : (period_label || 'January – June')}. Publications published within this period will appear here.`}
        </EmptyNote>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filteredFaculty.map((f, idx) => {
            const isExpanded = expandedFacultyId === f.instructor_id;
            return (
              <div
                key={f.instructor_id}
                style={{
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-card)',
                  overflow: 'hidden',
                  transition: 'box-shadow 0.2s',
                }}
              >
                {/* Faculty Card Header */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 12,
                    padding: '12px 16px',
                    background: isExpanded ? 'var(--bg-card-hover, rgba(0,0,0,0.02))' : 'transparent',
                    cursor: 'pointer',
                  }}
                  onClick={() => toggleExpand(f.instructor_id)}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span style={{ fontSize: '0.8125rem', fontWeight: 700, color: 'var(--text-muted)', width: 20 }}>
                      {idx + 1}
                    </span>
                    {f.photo ? (
                      <img
                        src={`/uploads/photos/${f.photo}`}
                        alt={f.name}
                        className="table__user-avatar"
                        style={{ width: 38, height: 38, borderRadius: '50%', objectFit: 'cover' }}
                      />
                    ) : (
                      <div
                        className="table__user-avatar"
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: '50%',
                          background: avatarColor(f.name),
                          color: '#fff',
                          fontWeight: 700,
                          fontSize: '0.75rem',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {getInitials(f.first_name, f.last_name)}
                      </div>
                    )}
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.875rem', color: 'var(--text-primary)' }}>
                        {f.name}
                        {f.academic_rank && (
                          <span style={{ fontSize: '0.75rem', fontWeight: 500, color: 'var(--text-muted)', marginLeft: 8 }}>
                            ({f.academic_rank})
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                        <span>{f.department || 'No department'}</span>
                        {f.campus && <span> · <i className="fas fa-map-marker-alt" style={{ fontSize: '0.7rem' }} /> {f.campus}</span>}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        background: 'var(--color-primary-light)',
                        color: 'var(--color-primary)',
                        padding: '4px 10px',
                        borderRadius: 6,
                        fontWeight: 700,
                        fontSize: '0.8125rem',
                      }}
                    >
                      <i className="fas fa-file-lines" />
                      {f.publication_count} {f.publication_count === 1 ? 'Publication' : 'Publications'}
                    </span>

                    {f.verified_count > 0 && (
                      <span
                        title={`${f.verified_count} Verified`}
                        style={{
                          fontSize: '0.75rem',
                          color: 'var(--color-success)',
                          fontWeight: 600,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <i className="fas fa-check-circle" /> {f.verified_count}
                      </span>
                    )}

                    {f.pending_count > 0 && (
                      <span
                        title={`${f.pending_count} Pending Verification`}
                        style={{
                          fontSize: '0.75rem',
                          color: 'var(--color-warning)',
                          fontWeight: 600,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <i className="fas fa-clock" /> {f.pending_count}
                      </span>
                    )}

                    <button
                      type="button"
                      className="btn btn--ghost btn--sm btn--icon"
                      style={{ color: 'var(--text-muted)' }}
                      title={isExpanded ? 'Collapse' : 'Expand publications'}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleExpand(f.instructor_id);
                      }}
                    >
                      <i className={`fas fa-chevron-${isExpanded ? 'up' : 'down'}`} />
                    </button>
                  </div>
                </div>

                {/* Expanded Publications List */}
                {isExpanded && (
                  <div style={{
                    padding: '12px 16px 16px',
                    borderTop: '1px solid var(--border-color-subtle)',
                    background: 'var(--bg-body, rgba(0,0,0,0.01))',
                  }}>
                    <div style={{
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: 'var(--text-muted)',
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      marginBottom: 8,
                    }}>
                      Publications Published in January – June:
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {f.publications.map((p) => {
                        const types = parseIndexTypes(p.index_type);
                        const isVerified = p.verification_status === 'verified';
                        return (
                          <div
                            key={p.id}
                            style={{
                              padding: '10px 12px',
                              borderRadius: 6,
                              border: '1px solid var(--border-color-subtle)',
                              background: 'var(--bg-card)',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 6,
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                              <div style={{ fontWeight: 600, fontSize: '0.8125rem', color: 'var(--text-primary)', flex: 1 }}>
                                {p.title}
                              </div>
                              <span
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 4,
                                  fontSize: '0.7rem',
                                  padding: '2px 8px',
                                  borderRadius: 999,
                                  fontWeight: 600,
                                  background: isVerified ? 'var(--color-success-light)' : 'var(--color-warning-light)',
                                  color: isVerified ? 'var(--color-success)' : 'var(--color-warning)',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                <i className={`fas ${isVerified ? 'fa-check-circle' : 'fa-hourglass-half'}`} />
                                {isVerified ? 'Verified' : 'For Verification'}
                              </span>
                            </div>

                            <div style={{
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              flexWrap: 'wrap',
                              gap: 8,
                              fontSize: '0.75rem',
                              color: 'var(--text-muted)',
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                                {p.journal_name && <span><i className="fas fa-book-open" style={{ marginRight: 4 }} /> {p.journal_name}</span>}
                                {p.publisher && <span>· {p.publisher}</span>}
                                <span>
                                  · <i className="fas fa-calendar" style={{ marginRight: 4 }} />
                                  {p.publication_date ? formatPubDate(p.publication_date) : `Published ${p.publication_year}`}
                                </span>
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                                {types.map(t => {
                                  const c = PUBLICATION_INDEX_COLORS[t] || PUBLICATION_INDEX_COLORS.non_indexed;
                                  return (
                                    <span
                                      key={t}
                                      style={{
                                        fontSize: '0.6875rem',
                                        padding: '1px 6px',
                                        borderRadius: 4,
                                        background: c.bg,
                                        color: c.color,
                                        fontWeight: 600,
                                      }}
                                    >
                                      {PUBLICATION_INDEX_TYPES[t] || t}
                                    </span>
                                  );
                                })}
                                {p.url && (
                                  <a
                                    href={p.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    style={{
                                      color: 'var(--color-primary)',
                                      fontSize: '0.75rem',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: 4,
                                      marginLeft: 4,
                                    }}
                                  >
                                    <i className="fas fa-external-link-alt" /> Link
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

/* ── Section ───────────────────────────────────────────────────────────── */

export default function AnalyticsSection({ analytics }) {
  const {
    loading, error, kpis, funnelSteps, deptBars, budgetBars,
    top_researchers, reviewer_activity, attention, attentionCount,
    midyear_faculty_publications,
  } = analytics;

  if (loading) {
    return (
      <div className="card" style={{ padding: 'var(--space-6)', marginTop: 'var(--space-8)' }}>
        <div className="skeleton skeleton--title" style={{ width: '30%' }} />
        <div className="skeleton skeleton--text" />
        <div className="skeleton skeleton--text" />
      </div>
    );
  }
  if (error) {
    return (
      <div className="alert alert--danger" style={{ marginTop: 'var(--space-8)' }}>
        Analytics could not be loaded: {error}
      </div>
    );
  }

  // A department breakdown of one row is a bar chart of nothing — it reads as
  // broken rather than empty. Same for a reviewer table with no decisions.
  const showDepartments = deptBars.length >= 2;
  const showReviewers   = FEATURES.evaluatorScoring && reviewer_activity.length > 0;

  return (
    <section className="analytics" aria-label="Institutional analytics">
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 12,
        marginBottom: 'var(--space-4)',
        paddingBottom: 'var(--space-2)',
        borderBottom: '1px solid var(--border-color-subtle)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 'var(--radius-md)',
            background: 'var(--color-primary-light)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            color: 'var(--color-primary)', fontSize: '0.9375rem',
          }}>
            <i className="fas fa-chart-pie" />
          </div>
          <div>
            <h2 style={{
              fontFamily: 'var(--font-heading)',
              fontSize: '1.125rem',
              fontWeight: 700,
              color: 'var(--text-primary)',
              margin: 0,
            }}>
              Institutional Analytics &amp; Oversight
            </h2>
            <p style={{ fontSize: '0.78rem', color: 'var(--text-muted)', margin: '2px 0 0' }}>
              University-wide operational indicators, review throughput, and resource allocation
            </p>
          </div>
        </div>
        <Link to="/reports" className="btn btn--outline btn--sm" style={{ gap: 6, fontSize: '0.78rem' }}>
          <i className="fas fa-chart-line" /> Full Reports &amp; Analytics
        </Link>
      </div>

      <MetricsStrip kpis={kpis} />

      {/* Mid-Year Publications (January – June) */}
      <div className="analytics__row" style={{ marginTop: 'var(--space-4)' }}>
        <MidYearPublicationsPanel
          data={midyear_faculty_publications}
          year={kpis.year || new Date().getFullYear()}
        />
      </div>

      {/* Panels are paired by natural height — two compact summaries, then two
          lists — so neither row leaves a tall column of dead space. */}
      <div className="split split--even split--stretch analytics__row">
        <PipelinePanel steps={funnelSteps} />
        {FEATURES.budget && (
        <BudgetPanel
          rows={budgetBars}
          allocated={kpis.budget_allocated}
          spent={kpis.budget_spent}
          utilization={kpis.budget_utilization ?? 0}
        />
        )}
      </div>

      <div className="split split--even split--stretch analytics__row">
        <AttentionPanel
          attention={attention}
          count={attentionCount}
          threshold={kpis.stalled_threshold_days ?? 14}
        />
        <ResearchersPanel rows={top_researchers} />
      </div>

      {(showDepartments || showReviewers) && (
        <div className="split split--even split--stretch analytics__row">
          {showDepartments && <DepartmentPanel rows={deptBars} />}
          {showReviewers   && <ReviewActivityPanel rows={reviewer_activity} />}
        </div>
      )}
    </section>
  );
}
