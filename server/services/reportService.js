const reports = require('../repositories/reportRepository');
const { proposalConditions } = require('../domain/proposalFilters');
const { orgScopeSql } = require('../utils/scope');

/** The org scope (migration 085) in the form the report repository takes. */
const scopeFor = (user) => (expr) => orgScopeSql(user, expr);

/** Matches the dashboard's "needs attention" threshold. */
const STALLED_THRESHOLD_DAYS = 14;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * The proposal filters every report view shares — domain/proposalFilters, the
 * same spec the Research list and Monitoring use, so a campus or college
 * filter selects the same rows on all three pages.
 *
 * `where` is the bare condition list (the report queries write their own
 * WHERE); `extra` is the same list as a suffix onto a LEFT JOIN's ON clause.
 */
function buildFilters(user, query) {
  const { conditions, params } = proposalConditions(user, query);
  return {
    conds: conditions,
    params,
    where: conditions.join(' AND '),
    extra: `AND ${conditions.join(' AND ')}`,
  };
}

const ReportService = {
  async stats(user, query) {
    const { where, params } = buildFilters(user, query);

    const proposals   = await reports.proposalStats(where, params);
    const review      = await reports.reviewStats(where, params);
    const faculty     = await reports.countFaculty(scopeFor(user));
    const departments = await reports.countDepartments();
    const years       = await reports.distinctYears();
    const deptNames   = await reports.departmentNames();

    return {
      proposals,
      review,
      total_faculty: faculty,
      total_departments: departments,
      years: years.map(r => r.yr),
      departments: deptNames.map(r => r.name),
    };
  },

  byDepartment(user, query) {
    const { extra, params } = buildFilters(user, query);
    return reports.byDepartment(extra, params);
  },

  byStage(user) {
    return reports.byStage(scopeFor(user));
  },

  /** Submissions per month, with every month present even when empty. */
  async monthlyTrend(user, query) {
    const year = query.year || new Date().getFullYear();
    const rows = await reports.monthlyTrend(year, scopeFor(user));

    return MONTHS.map((label, i) => {
      const found = rows.find(r => Number(r.month) === i + 1);
      return { label, submissions: found ? Number(found.submissions) : 0 };
    });
  },

  budgetDistribution(user) {
    return reports.budgetDistribution(scopeFor(user));
  },

  byYear(user) {
    return reports.byYear(scopeFor(user));
  },

  async turnaround(user, query) {
    const { conds, params } = buildFilters(user, query);

    const durations = await reports.durations(conds.join(' AND '), params);

    const stalledWhere = [
      ...conds,
      "rp.stage IN ('submitted','research_hearing','in_house_review', 'review_completed', 'deferred')",
      'rp.submitted_at IS NOT NULL',
    ].join(' AND ');
    const stalled = await reports.stalledProposals(stalledWhere, params, STALLED_THRESHOLD_DAYS);

    return {
      avg_review_days: durations.avg_review_days,
      avg_completion_days: durations.avg_completion_days,
      stalled_threshold_days: STALLED_THRESHOLD_DAYS,
      stalled: stalled.map(r => ({
        id: r.id,
        title: r.title,
        stage: r.stage,
        instructor: [r.first_name, r.last_name].filter(Boolean).join(' '),
        department: r.department,
        days_pending: Number(r.days_pending),
      })),
    };
  },

  async reviewerLoad() {
    const rows = await reports.reviewerLoad();

    return rows.map(r => ({
      ...r,
      assigned:  Number(r.assigned),
      submitted: Number(r.submitted),
      pending:   Number(r.pending),
      declined:  Number(r.declined),
      overdue:   Number(r.overdue),
      avg_turnaround_days: r.avg_turnaround_days === null ? null : Number(r.avg_turnaround_days),
      avg_score_given:     r.avg_score_given === null ? null : Number(r.avg_score_given),
    }));
  },

  /** Proposals & completions grouped by EVSU campus. */
  byCampus(user, query) {
    const { extra, params } = buildFilters(user, query);
    return reports.byCampus(extra, params);
  },

  /** Proposals & completions grouped by faculty academic rank. */
  byRank(user, query) {
    const { extra, params } = buildFilters(user, query);
    return reports.byRank(extra, params);
  },

  /** Proposals & completions grouped by school/college (departments.college). */
  byCollege(user, query) {
    const { extra, params } = buildFilters(user, query);
    return reports.byCollege(extra, params);
  },

  /**
   * Funding already received per DOST Survey category — 5 fixed keys
   * (institution/other_gov/private/foreign/other_sources), each with a
   * proposal count and total PHP amount. Distinct from the manual
   * research-potential tags surfaced via /proposals?tags=.
   */
  async byFundingSource(user) {
    const rows = await reports.fundingBySource(scopeFor(user));
    return rows.map(r => ({
      source: r.source,
      proposal_count: Number(r.proposal_count),
      total_amount: r.total_amount === null ? 0 : Number(r.total_amount),
    }));
  },

  /** Publication counts grouped by index type, rank, campus, college and optional year. */
  async publicationStats(user, query) {
    const year = query.year ? Number(query.year) : null;
    const scope = scopeFor(user);
    const [byIndex, byYear, topPublishers, byRank, byCampus, byCollege] = await Promise.all([
      reports.publicationsByIndex(year, scope),
      reports.publicationsByYear(scope),
      reports.topPublishers(year, scope),
      reports.publicationsByRank(year, scope),
      reports.publicationsByCampus(year, scope),
      reports.publicationsByCollege(year, scope),
    ]);
    return { byIndex, byYear, topPublishers, byRank, byCampus, byCollege };
  },

  /** Institution-wide research-outcome monitoring: overdue studies and what became of completed ones. */
  async outcomesMonitoring(user) {
    const scope = scopeFor(user);
    const [
      overdue, completed, published, policyLinked, techTransferByStage, commercializationByStage,
    ] = await Promise.all([
      reports.overdueCount(scope),
      reports.completedCount(scope),
      reports.publishedCount(scope),
      reports.policyLinkedCount(scope),
      reports.techTransferByStage(scope),
      reports.commercializationByStage(scope),
    ]);

    return {
      overdue: Number(overdue) || 0,
      completed: Number(completed) || 0,
      published: Number(published) || 0,
      policy_linked: Number(policyLinked) || 0,
      tech_transfer_by_stage: techTransferByStage.map(r => ({ stage: r.stage, count: Number(r.count) })),
      commercialization_by_stage: commercializationByStage.map(r => ({ stage: r.stage, count: Number(r.count) })),
    };
  },

  STALLED_THRESHOLD_DAYS,
};

module.exports = ReportService;
