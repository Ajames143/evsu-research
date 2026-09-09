import { Link } from 'react-router-dom';
import { CHART_SERIES, STAGE_LABELS } from '../../utils/constants.js';
import { getInitials, avatarColor, truncate } from '../../utils/helpers.js';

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

/* ── Small building blocks ─────────────────────────────────────────────── */

/**
 * Section wrapper. Every panel is a flex column filling its grid row, so two
 * panels sitting side by side end level with each other however much content
 * they hold — ragged card bottoms were the main source of visual noise.
 */
function Panel({ title, hint, action, children }) {
  return (
    <div className="card panel">
      <div className="panel__head">
        <div>
          <h3 className="card__title">{title}</h3>
          {hint ? <p className="panel__hint">{hint}</p> : null}
        </div>
        {action}
      </div>
      <div className="panel__body">{children}</div>
    </div>
  );
}

function EmptyNote({ icon = 'fa-circle-info', children }) {
  return (
    <p className="panel__empty">
      <i className={`fas ${icon}`} aria-hidden="true" />
      {children}
    </p>
  );
}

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
    {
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
  ];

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
      items: attention.ethics_pending.map(e => ({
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

/* ── Section ───────────────────────────────────────────────────────────── */

export default function AnalyticsSection({ analytics }) {
  const {
    loading, error, kpis, funnelSteps, deptBars, budgetBars,
    top_researchers, reviewer_activity, attention, attentionCount,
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
  const showReviewers   = reviewer_activity.length > 0;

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

      {/* Panels are paired by natural height — two compact summaries, then two
          lists — so neither row leaves a tall column of dead space. */}
      <div className="split split--even split--stretch analytics__row">
        <PipelinePanel steps={funnelSteps} />
        <BudgetPanel
          rows={budgetBars}
          allocated={kpis.budget_allocated}
          spent={kpis.budget_spent}
          utilization={kpis.budget_utilization ?? 0}
        />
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
