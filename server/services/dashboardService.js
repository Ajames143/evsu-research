const dashboard = require('../repositories/dashboardRepository');
const { isScoped, scopedInstructorId, isOrgScoped, orgScopeSql } = require('../utils/scope');
const { buildRecentProposalsWorkbook } = require('../infrastructure/reportWorkbook');

/**
 * A proposal sitting in submitted/under_review longer than this is flagged as
 * stalled — the same threshold the Reports turnaround view uses.
 */
const STALLED_THRESHOLD_DAYS = 14;

const num = (v) => Number(v || 0);
const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

/** The requested year, clamped to something the data could plausibly cover. */
function resolveYear(raw) {
  const currentYear = new Date().getFullYear();
  const year = parseInt(raw, 10);
  return (!Number.isNaN(year) && year >= 2000 && year <= currentYear + 1) ? year : currentYear;
}

/**
 * Every proposal for oversight roles — within a coordinator's or executive's
 * campus or college (migration 085) — and only their own for everyone else.
 */
function proposalScope(user) {
  const scopeParams = [];
  let scopeWhere = 'WHERE rp.deleted_at IS NULL';
  if (isScoped(user)) {
    scopeWhere += ' AND rp.instructor_id = ?';
    scopeParams.push(scopedInstructorId(user));
  }
  if (isOrgScoped(user)) {
    const org = orgScopeSql(user, 'rp.instructor_id');
    scopeWhere += ` AND ${org.sql}`;
    scopeParams.push(...org.params);
  }
  return { scopeWhere, scopeParams };
}

/** The org scope in the form the dashboard repository takes. */
const scopeFor = (user) => (expr) => orgScopeSql(user, expr);

const DashboardService = {
  /** The dashboard's recent proposals as a styled workbook, scoped like the dashboard itself. */
  async exportRecent(user) {
    const { scopeWhere, scopeParams } = proposalScope(user);
    const rows = await dashboard.findRecent(scopeWhere, scopeParams);
    return { filename: 'recent-proposals.xlsx', workbook: buildRecentProposalsWorkbook(rows) };
  },

  /**
   * The signed-in user's dashboard.
   *
   * Oversight roles see institution-wide figures; everyone else sees their own.
   * Scoping fails closed: a faculty user with no profile matches nothing rather
   * than everything (see utils/scope.js).
   */
  async stats(user, query) {
    const ownRecordsOnly = isScoped(user);
    const { scopeWhere, scopeParams } = proposalScope(user);

    const total      = await dashboard.countProposals(scopeWhere, scopeParams);
    const stageRows  = await dashboard.countByStage(scopeWhere, scopeParams);
    const recentRows = await dashboard.findRecent(scopeWhere, scopeParams);

    const year = resolveYear(query.year);
    const monthParams = [year];
    let monthScope = '';
    if (ownRecordsOnly) {
      monthScope = 'AND rp.instructor_id = ?';
      monthParams.push(scopedInstructorId(user));
    }
    if (isOrgScoped(user)) {
      const org = orgScopeSql(user, 'rp.instructor_id');
      monthScope += ` AND ${org.sql}`;
      monthParams.push(...org.params);
    }
    const monthlyRows = await dashboard.monthlyTrend(monthScope, monthParams);

    let pendingReviews = 0;
    let totalFaculty   = 0;
    if (!ownRecordsOnly) {
      pendingReviews = await dashboard.countPendingReviews(scopeFor(user));
      totalFaculty   = await dashboard.countFaculty(scopeFor(user));
    }

    const stageMap = Object.fromEntries(stageRows.map(r => [r.stage, Number(r.count)]));

    const monthMap = Object.fromEntries(monthlyRows.map(r => [r.month, r]));
    const monthly_trend = Array.from({ length: 12 }, (_, i) => ({
      month: i + 1,
      submitted: num(monthMap[i + 1]?.submitted),
      completed: num(monthMap[i + 1]?.completed),
    }));

    return {
      stats: {
        total_proposals: Number(total),
        pending_reviews: pendingReviews,
        total_faculty:   totalFaculty,
        approved:  stageMap.approved  || 0,
        ongoing:   stageMap.ongoing   || 0,
        completed: stageMap.completed || 0,
        submitted: stageMap.submitted || 0,
        revision:  stageMap.revision  || 0,
        rejected:  stageMap.rejected  || 0,
        draft:     stageMap.draft     || 0,
        // The two review tracks, kept apart — 'under_review' could never tell a
        // Research Hearing from an In-House Review.
        research_hearing: stageMap.research_hearing || 0,
        in_house_review:  stageMap.in_house_review  || 0,
      },
      stage_chart:      stageRows.map(r => ({ ...r, count: Number(r.count) })),
      recent_proposals: recentRows,
      monthly_trend,
      year,
    };
  },

  /**
   * Institution-wide operational analytics.
   *
   * Everything here answers "what needs attention right now", which is
   * deliberately different from reports (historical, filterable, exportable).
   * The figures are unscoped by design, so the route restricts this to
   * oversight roles.
   */
  async analytics(user, query) {
    const year = resolveYear(query.year);
    const scope = scopeFor(user);

    const [
      funnel, turnaround, budget, participation, outputs,
      deptRows, budgetCatRows, pubIndexRows, topRows, reviewerRows,
      stalledRows, milestoneRows, ethicsRows,
    ] = await Promise.all([
      dashboard.funnel(scope),
      dashboard.turnaround(scope),
      dashboard.budgetTotals(scope),
      dashboard.participation(scope),
      dashboard.outputs(year, scope),
      dashboard.departmentScoreboard(scope),
      dashboard.budgetByCategory(scope),
      dashboard.publicationsByIndex(year, scope),
      dashboard.topResearchers(scope),
      // Reviewer throughput is the office's own workload, not a campus figure.
      isOrgScoped(user) ? Promise.resolve([]) : dashboard.reviewerActivity(),
      dashboard.stalledProposals(STALLED_THRESHOLD_DAYS, scope),
      dashboard.overdueMilestones(scope),
      dashboard.pendingEthics(scope),
    ]);

    const decided   = num(funnel.approved) + num(funnel.rejected);
    const allocated = num(budget.allocated);
    const spent     = num(budget.spent);

    // Fold the comma-separated index_type lists into per-index totals.
    const indexTotals = {};
    for (const row of pubIndexRows) {
      const types = String(row.index_type || '').split(',').map(t => t.trim()).filter(Boolean);
      for (const type of (types.length ? types : ['non_indexed'])) {
        indexTotals[type] = (indexTotals[type] || 0) + num(row.count);
      }
    }

    // Budget lines are per-proposal rows, so the same category appears many
    // times across the institution — merge them into one bar per category.
    const catTotals = new Map();
    for (const row of budgetCatRows) {
      const key = row.category || 'Uncategorised';
      const acc = catTotals.get(key) || { category: key, allocated: 0, spent: 0 };
      acc.allocated += num(row.allocated);
      acc.spent     += num(row.spent);
      catTotals.set(key, acc);
    }

    return {
      year,
      kpis: {
        approval_rate:      pct(num(funnel.approved), decided),
        decided_proposals:  decided,
        completion_rate:    pct(num(funnel.completed), num(funnel.approved)),
        avg_decision_days:  turnaround.avg_decision_days === null ? null : Number(turnaround.avg_decision_days),
        avg_cycle_days:     turnaround.avg_cycle_days === null ? null : Number(turnaround.avg_cycle_days),
        budget_allocated:   allocated,
        budget_spent:       spent,
        budget_pending:     num(budget.pending),
        budget_utilization: pct(spent, allocated),
        total_faculty:      num(participation.total_faculty),
        active_faculty:     num(participation.active_faculty),
        participation_rate: pct(num(participation.active_faculty), num(participation.total_faculty)),
        publications:       num(outputs.publications),
        disseminations:     num(outputs.disseminations),
        stalled_count:      stalledRows.length,
        stalled_threshold_days: STALLED_THRESHOLD_DAYS,
      },
      funnel: [
        { key: 'submitted', label: 'Submitted', count: num(funnel.submitted) },
        { key: 'reviewed',  label: 'Reviewed',  count: num(funnel.reviewed)  },
        { key: 'approved',  label: 'Approved',  count: num(funnel.approved)  },
        { key: 'ongoing',   label: 'Ongoing',   count: num(funnel.ongoing)   },
        { key: 'completed', label: 'Completed', count: num(funnel.completed) },
      ],
      departments: deptRows.map(r => ({
        id: r.id,
        name: r.name,
        code: r.code,
        faculty:   num(r.faculty),
        proposals: num(r.proposals),
        approved:  num(r.approved),
        completed: num(r.completed),
        budget:    num(r.budget),
        completion_rate: pct(num(r.completed), num(r.proposals)),
      })),
      budget_by_category: [...catTotals.values()]
        .sort((a, b) => b.allocated - a.allocated)
        .slice(0, 6)
        .map(c => ({ ...c, utilization: pct(c.spent, c.allocated) })),
      publications_by_index: Object.entries(indexTotals)
        .map(([index_type, count]) => ({ index_type, count }))
        .sort((a, b) => b.count - a.count),
      top_researchers: topRows.map(r => ({
        id: r.id,
        first_name: r.first_name,
        last_name: r.last_name,
        photo: r.photo,
        department: r.department,
        proposals:    num(r.proposals),
        completed:    num(r.completed),
        publications: num(r.publications),
      })),
      reviewer_activity: reviewerRows.map(r => ({
        id: r.id,
        name: [r.first_name, r.last_name].filter(Boolean).join(' ') || r.email,
        decisions:  num(r.decisions),
        approvals:  num(r.approvals),
        rejections: num(r.rejections),
        revisions:  num(r.revisions),
      })),
      attention: {
        stalled: stalledRows.map(r => ({
          id: r.id,
          title: r.title,
          stage: r.stage,
          instructor: [r.first_name, r.last_name].filter(Boolean).join(' '),
          days_pending: num(r.days_pending),
        })),
        overdue_milestones: milestoneRows.map(r => ({
          id: r.id,
          title: r.title,
          due_date: r.due_date,
          proposal_id: r.proposal_id,
          proposal_title: r.proposal_title,
          days_overdue: num(r.days_overdue),
        })),
        ethics_pending: ethicsRows.map(r => ({
          id: r.id,
          protocol_number: r.protocol_number,
          status: r.status,
          proposal_id: r.proposal_id,
          proposal_title: r.proposal_title,
          days_waiting: r.days_waiting === null ? null : num(r.days_waiting),
        })),
      },
    };
  },

  STALLED_THRESHOLD_DAYS,
};

module.exports = DashboardService;
