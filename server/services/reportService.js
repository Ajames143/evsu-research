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
    const effectiveQuery = { ...query, year: query.year || new Date().getFullYear() };
    const { where, params } = buildFilters(user, effectiveQuery);
    const rows = await reports.monthlyTrend(where, params);

    return MONTHS.map((label, i) => {
      const found = rows.find(r => Number(r.month) === i + 1);
      return { label, submissions: found ? Number(found.submissions) : 0 };
    });
  },

  budgetDistribution(user, query) {
    const { where, params } = buildFilters(user, query);
    return reports.budgetDistribution(where, params);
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
  async byFundingSource(user, query) {
    const { where, params } = buildFilters(user, query);
    const rows = await reports.fundingBySource(where, params);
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
    const [byIndex, byYear, topPublishers, byRank, byCampus, byCollege, midYearRows] = await Promise.all([
      reports.publicationsByIndex(query, scope),
      reports.publicationsByYear(query, scope),
      reports.topPublishers(query, scope),
      reports.publicationsByRank(query, scope),
      reports.publicationsByCampus(query, scope),
      reports.publicationsByCollege(query, scope),
      reports.facultyPublicationsMidYear({
        year,
        dateFrom: query.date_from,
        dateTo: query.date_to,
        quarter: query.quarter,
        track: query.track,
        department: query.department,
        campus: query.campus,
      }, scope),
    ]);

    const midYearFacultyMap = new Map();
    for (const row of midYearRows) {
      let fac = midYearFacultyMap.get(row.instructor_id);
      if (!fac) {
        fac = {
          instructor_id: row.instructor_id,
          first_name: row.first_name,
          last_name: row.last_name,
          name: [row.first_name, row.last_name].filter(Boolean).join(' '),
          photo: row.photo,
          academic_rank: row.academic_rank,
          campus: row.campus,
          college: row.college,
          department: row.department,
          department_code: row.department_code,
          publication_count: 0,
          verified_count: 0,
          pending_count: 0,
          publications: [],
        };
        midYearFacultyMap.set(row.instructor_id, fac);
      }
      fac.publication_count += 1;
      if (row.verification_status === 'verified') {
        fac.verified_count += 1;
      } else {
        fac.pending_count += 1;
      }
      fac.publications.push({
        id: row.publication_id,
        title: row.title,
        publication_type: row.publication_type,
        journal_name: row.journal_name,
        volume_no: row.volume_no,
        issue_no: row.issue_no,
        publisher: row.publisher,
        index_type: row.index_type,
        status: row.status,
        publication_status: row.publication_status,
        verification_status: row.verification_status,
        publication_year: row.publication_year,
        publication_date: row.publication_date,
        effective_date: row.effective_date,
        publication_month: row.publication_month,
        url: row.url,
      });
    }

    const midYearPublishers = [...midYearFacultyMap.values()].sort((a, b) => b.publication_count - a.publication_count);

    return {
      byIndex,
      byYear,
      topPublishers,
      byRank,
      byCampus,
      byCollege,
      midYearPublishers,
      midYearSummary: {
        year,
        period_label: query.date_from && query.date_to
          ? `${query.date_from} to ${query.date_to}`
          : (query.quarter && query.quarter !== 'all' && query.quarter !== 'midyear'
              ? `Quarter ${query.quarter} ${year || 'All years'}`
              : `January – June ${year || 'All years'}`),
        date_from: query.date_from || null,
        date_to: query.date_to || null,
        quarter: query.quarter || 'all',
        track: query.track || 'publication',
        total_publications: midYearRows.length,
        total_faculty: midYearPublishers.length,
        verified_count: midYearRows.filter(r => r.verification_status === 'verified').length,
        pending_count: midYearRows.filter(r => r.verification_status !== 'verified').length,
      },
    };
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
