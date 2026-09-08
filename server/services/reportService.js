const reports = require('../repositories/reportRepository');
const { buildProposalsWorkbook } = require('../infrastructure/reportWorkbook');

/** Matches the dashboard's "needs attention" threshold. */
const STALLED_THRESHOLD_DAYS = 14;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * The year / department / stage filter every report view shares.
 *
 * Four handlers rebuilt this by hand; one definition means a filter added here
 * reaches all of them, and none of them can disagree about what a filter means.
 */
function buildFilters(query) {
  const conds  = ['rp.deleted_at IS NULL'];
  const params = [];

  if (query.year)       { conds.push('YEAR(rp.created_at) = ?'); params.push(query.year); }
  if (query.department) { conds.push('d.name = ?');              params.push(query.department); }
  if (query.stage)      { conds.push('rp.stage = ?');            params.push(query.stage); }
  if (query.campus)     { conds.push('i.campus = ?');            params.push(query.campus); }

  return {
    conds,
    params,
    where: conds.join(' AND '),
    /** The same conditions as a suffix onto an existing ON/WHERE clause. */
    extra: `AND ${conds.join(' AND ')}`,
  };
}

const ReportService = {
  async stats(query) {
    const { where, params } = buildFilters(query);

    const proposals   = await reports.proposalStats(where, params);
    const review      = await reports.reviewStats(where, params);
    const faculty     = await reports.countFaculty();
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

  byDepartment(query) {
    const { extra, params } = buildFilters(query);
    return reports.byDepartment(extra, params);
  },

  byStage() {
    return reports.byStage();
  },

  /** Submissions per month, with every month present even when empty. */
  async monthlyTrend(query) {
    const year = query.year || new Date().getFullYear();
    const rows = await reports.monthlyTrend(year);

    return MONTHS.map((label, i) => {
      const found = rows.find(r => Number(r.month) === i + 1);
      return { label, submissions: found ? Number(found.submissions) : 0 };
    });
  },

  budgetDistribution() {
    return reports.budgetDistribution();
  },

  byYear() {
    return reports.byYear();
  },

  async turnaround(query) {
    const { conds, params } = buildFilters(query);

    const durations = await reports.durations(conds.join(' AND '), params);

    const stalledWhere = [
      ...conds,
      "rp.stage IN ('submitted','research_hearing','in_house_review')",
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

  /** The filtered report as a workbook, ready to stream. */
  async exportWorkbook(query) {
    const { where, extra, params } = buildFilters(query);

    const summary      = await reports.exportSummary(where, params);
    const byDepartment = await reports.byDepartment(extra, params);
    const proposals    = await reports.exportProposals(where, params);

    return buildProposalsWorkbook({ summary, byDepartment, proposals });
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
  byCampus(query) {
    const { extra, params } = buildFilters(query);
    return reports.byCampus(extra, params);
  },

  /** Proposals & completions grouped by faculty academic rank. */
  byRank(query) {
    const { extra, params } = buildFilters(query);
    return reports.byRank(extra, params);
  },

  /** Proposals & completions grouped by school/college (departments.college). */
  byCollege(query) {
    const { extra, params } = buildFilters(query);
    return reports.byCollege(extra, params);
  },

  /**
   * Funding already received per DOST Survey category — 5 fixed keys
   * (institution/other_gov/private/foreign/other_sources), each with a
   * proposal count and total PHP amount. Distinct from the manual
   * research-potential tags surfaced via /proposals?tags=.
   */
  async byFundingSource() {
    const rows = await reports.fundingBySource();
    return rows.map(r => ({
      source: r.source,
      proposal_count: Number(r.proposal_count),
      total_amount: r.total_amount === null ? 0 : Number(r.total_amount),
    }));
  },

  /** Publication counts grouped by index type, rank, campus, college and optional year. */
  async publicationStats(query) {
    const year = query.year ? Number(query.year) : null;
    const [byIndex, byYear, topPublishers, byRank, byCampus, byCollege] = await Promise.all([
      reports.publicationsByIndex(year),
      reports.publicationsByYear(),
      reports.topPublishers(year),
      reports.publicationsByRank(year),
      reports.publicationsByCampus(year),
      reports.publicationsByCollege(year),
    ]);
    return { byIndex, byYear, topPublishers, byRank, byCampus, byCollege };
  },

  /** Institution-wide research-outcome monitoring: overdue studies and what became of completed ones. */
  async outcomesMonitoring() {
    const [
      overdue, completed, published, policyLinked, techTransferByStage, commercializationByStage,
    ] = await Promise.all([
      reports.overdueCount(),
      reports.completedCount(),
      reports.publishedCount(),
      reports.policyLinkedCount(),
      reports.techTransferByStage(),
      reports.commercializationByStage(),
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
