const { BaseRepository } = require('../data/BaseRepository');
const { CAMPUS_EXPR, COLLEGE_EXPR } = require('../domain/proposalFilters');

/**
 * `scope` is (facultyIdExpr) => ({ sql, params }) from utils/scope orgScopeSql,
 * limiting a coordinator or executive to their campus or college (migration 085).
 * The filtered reports get the same limit through proposalConditions.
 */
const UNSCOPED = () => ({ sql: '1 = 1', params: [] });

function publicationFilters(query = {}, scope = UNSCOPED, { temporal = true } = {}) {
  const s = scope('p.instructor_id');
  const conditions = [
    'p.deleted_at IS NULL',
    "p.status = 'completed'",
    "p.verification_status = 'verified'",
    s.sql,
  ];
  const params = [...s.params];
  const effectiveDate = 'COALESCE(p.publication_date, p.created_at)';

  if (query.department) {
    conditions.push('d.name = ?');
    params.push(query.department);
  }
  if (query.campus) {
    conditions.push('f.campus = ?');
    params.push(query.campus);
  }
  if (temporal && query.year && query.year !== 'all') {
    conditions.push(`(p.publication_year = ? OR YEAR(${effectiveDate}) = ?)`);
    params.push(Number(query.year), Number(query.year));
  }
  if (temporal && query.date_from) {
    conditions.push(`${effectiveDate} >= ?`);
    params.push(query.date_from);
  }
  if (temporal && query.date_to) {
    conditions.push(`${effectiveDate} <= ?`);
    params.push(query.date_to);
  }
  if (temporal && query.quarter && query.quarter !== 'all') {
    const quarterRanges = { 1: [1, 3], 2: [4, 6], 3: [7, 9], 4: [10, 12], midyear: [1, 6] };
    const range = quarterRanges[query.quarter];
    if (range) {
      conditions.push(`MONTH(${effectiveDate}) BETWEEN ? AND ?`);
      params.push(...range);
    }
  }

  return { where: conditions.join(' AND '), params };
}

/** Historical, filterable reporting reads. */
class ReportRepository extends BaseRepository {
  constructor() {
    super('research_proposals');
  }

  proposalStats(where, params) {
    return this.row(`
      SELECT
        COUNT(*)                        AS total,
        SUM(rp.stage='approved')       AS approved,
        SUM(rp.stage='completed')      AS completed,
        SUM(rp.stage='ongoing')        AS ongoing,
        SUM(rp.stage='submitted')      AS submitted,
        SUM(rp.stage='research_hearing') AS research_hearing,
        SUM(rp.stage='in_house_review')  AS in_house_review,
        SUM(rp.stage='rejected')       AS rejected,
        ROUND(AVG(NULLIF(rp.budget,0))) AS avg_budget,
        ROUND(
          100.0 * SUM(rp.stage IN('approved','completed','ongoing'))
          / NULLIF(COUNT(*),0), 1
        ) AS approval_rate,
        ROUND(AVG(
          CASE WHEN rp.start_date IS NOT NULL AND rp.end_date IS NOT NULL
               THEN DATEDIFF(rp.end_date, rp.start_date) END
        )) AS avg_duration_days
      FROM research_proposals rp
      JOIN faculty f ON rp.instructor_id = f.id
      JOIN departments d ON f.department_id  = d.id
      WHERE ${where}
    `, params);
  }

  /**
   * What the panel is actually producing. Scoped by the same filters via a join
   * back onto the filtered proposal set, so a year or department filter narrows
   * the review numbers too.
   */
  reviewStats(where, params) {
    return this.row(`
      SELECT
        ROUND(AVG(panel.panel_score), 2) AS avg_panel_score,
        ROUND(AVG(panel.reviewer_count), 2) AS avg_reviewers_per_panel,
        ROUND(AVG(panel.turnaround_days), 1) AS avg_review_turnaround_days
      FROM (
        SELECT r.proposal_id,
               AVG(r.total_score) AS panel_score,
               COUNT(*) AS reviewer_count,
               AVG(DATEDIFF(a.submitted_at, a.assigned_at)) AS turnaround_days
          FROM reviews r
          JOIN review_assignments a ON a.id = r.assignment_id
          JOIN research_proposals rp ON rp.id = r.proposal_id
          JOIN faculty f ON rp.instructor_id = f.id
          JOIN departments d ON f.department_id = d.id
         WHERE r.is_panel_decision = 0 AND r.total_score IS NOT NULL AND ${where}
         GROUP BY r.proposal_id
      ) panel
    `, params);
  }

  countFaculty(scope = UNSCOPED) {
    const s = scope('f.id');
    return this.value(`SELECT COUNT(*) AS total FROM faculty f WHERE ${s.sql}`, s.params);
  }

  countDepartments() {
    return this.value('SELECT COUNT(*) AS total FROM departments');
  }

  /** Years present in the data, for the filter dropdown. */
  distinctYears() {
    return this.rows(
      'SELECT DISTINCT YEAR(created_at) AS yr FROM research_proposals WHERE deleted_at IS NULL ORDER BY yr DESC'
    );
  }

  departmentNames() {
    return this.rows('SELECT name FROM departments ORDER BY name');
  }

  byDepartment(extraWhere, params) {
    return this.rows(`
      SELECT d.name AS department,
             COUNT(rp.id)                                   AS total,
             SUM(rp.stage='completed')                     AS completed,
             SUM(rp.stage='approved')                      AS approved,
             SUM(rp.stage IN('submitted','research_hearing','in_house_review', 'review_completed', 'deferred'))  AS pending,
             ROUND(100.0 * SUM(rp.stage='completed') / NULLIF(COUNT(rp.id),0), 1) AS rate,
             SUM(NULLIF(rp.budget,0))                       AS total_budget
      FROM departments d
      LEFT JOIN faculty f  ON f.department_id = d.id
      LEFT JOIN research_proposals rp ON rp.instructor_id = f.id ${extraWhere}
      GROUP BY d.id ORDER BY total DESC
    `, params);
  }

  byStage(scope = UNSCOPED) {
    const s = scope('instructor_id');
    return this.rows(
      `SELECT stage, COUNT(*) AS count FROM research_proposals WHERE deleted_at IS NULL AND ${s.sql} GROUP BY stage`,
      s.params
    );
  }

  monthlyTrend(where, params) {
    return this.rows(`
      SELECT MONTH(rp.created_at) AS month, COUNT(*) AS submissions
      FROM research_proposals rp
      JOIN faculty f ON rp.instructor_id = f.id
      JOIN departments d ON f.department_id = d.id
      WHERE ${where}
      GROUP BY month ORDER BY month
    `, params);
  }

  budgetDistribution(where, params) {
    return this.row(`
      SELECT
        SUM(rp.budget > 0 AND rp.budget < 100000)           AS below_100k,
        SUM(rp.budget >= 100000 AND rp.budget < 200000)     AS b100k_200k,
        SUM(rp.budget >= 200000 AND rp.budget < 500000)     AS b200k_500k,
        SUM(rp.budget >= 500000)                            AS above_500k
      FROM research_proposals rp
      JOIN faculty f ON rp.instructor_id = f.id
      JOIN departments d ON f.department_id = d.id
      WHERE ${where}
    `, params);
  }

  byYear(scope = UNSCOPED) {
    const s = scope('instructor_id');
    return this.rows(
      `SELECT YEAR(created_at) AS year, COUNT(*) AS count FROM research_proposals
        WHERE deleted_at IS NULL AND ${s.sql} GROUP BY year ORDER BY year DESC`,
      s.params
    );
  }

  durations(where, params) {
    return this.row(`
      SELECT
        ROUND(AVG(
          CASE WHEN rp.submitted_at IS NOT NULL AND rp.approved_at IS NOT NULL
               THEN DATEDIFF(rp.approved_at, rp.submitted_at) END
        )) AS avg_review_days,
        ROUND(AVG(
          CASE WHEN rp.approved_at IS NOT NULL AND rp.end_date IS NOT NULL
               THEN DATEDIFF(rp.end_date, rp.approved_at) END
        )) AS avg_completion_days
      FROM research_proposals rp
      JOIN faculty f ON rp.instructor_id = f.id
      JOIN departments d ON f.department_id  = d.id
      WHERE ${where}
    `, params);
  }

  stalledProposals(where, params, thresholdDays) {
    return this.rows(`
      SELECT
        rp.id, rp.title, rp.stage,
        f.first_name, f.last_name,
        d.name AS department,
        DATEDIFF(NOW(), rp.submitted_at) AS days_pending
      FROM research_proposals rp
      JOIN faculty f ON rp.instructor_id = f.id
      JOIN departments d ON f.department_id = d.id
      WHERE ${where} AND DATEDIFF(NOW(), rp.submitted_at) > ?
      ORDER BY days_pending DESC
      LIMIT 20
    `, [...params, thresholdDays]);
  }

  /**
   * Assignments per reviewer. Panel workload is invisible otherwise: without
   * this a chair cannot see that the same two people are carrying every
   * hearing, which is the report a research office actually asks for.
   */
  reviewerLoad() {
    return this.rows(`
      SELECT u.id AS reviewer_id,
             COALESCE(NULLIF(TRIM(CONCAT(COALESCE(f.first_name,''),' ',COALESCE(f.last_name,''))),''), u.email) AS reviewer,
             u.role,
             d.name AS department,
             COUNT(*) AS assigned,
             SUM(a.status = 'submitted') AS submitted,
             SUM(a.status = 'pending')   AS pending,
             SUM(a.status = 'declined')  AS declined,
             SUM(a.status = 'pending' AND a.due_date IS NOT NULL AND a.due_date < CURDATE()) AS overdue,
             ROUND(AVG(CASE WHEN a.status = 'submitted'
                            THEN DATEDIFF(a.submitted_at, a.assigned_at) END), 1) AS avg_turnaround_days,
             ROUND(AVG(r.total_score), 2) AS avg_score_given
        FROM review_assignments a
        JOIN users u ON u.id = a.reviewer_id
        LEFT JOIN faculty f ON f.user_id = u.id
        LEFT JOIN departments d ON d.id = f.department_id
        LEFT JOIN reviews r ON r.assignment_id = a.id
       GROUP BY u.id, reviewer, u.role, d.name
       ORDER BY assigned DESC, reviewer
    `);
  }

  /**
   * Research output (proposals submitted + completed) grouped by EVSU campus —
   * the presenter's campus, falling back to the proponent's profile, as
   * everywhere else (domain/proposalFilters CAMPUS_EXPR). Faculty with no
   * proposals still produce their profile campus, at zero.
   */
  byCampus(extraWhere, params) {
    return this.rows(`
      SELECT
        COALESCE(${CAMPUS_EXPR}, 'Unknown') AS campus,
        COUNT(rp.id)                                                               AS total,
        SUM(rp.stage = 'completed')                                                AS completed,
        SUM(rp.stage = 'approved')                                                 AS approved,
        SUM(rp.stage IN('submitted','research_hearing','in_house_review', 'review_completed', 'deferred'))          AS pending,
        ROUND(100.0 * SUM(rp.stage = 'completed') / NULLIF(COUNT(rp.id), 0), 1)   AS completion_rate,
        SUM(NULLIF(rp.budget, 0))                                                  AS total_budget
      FROM faculty f
      JOIN departments d ON d.id = f.department_id
      LEFT JOIN research_proposals rp ON rp.instructor_id = f.id ${extraWhere}
      GROUP BY campus
      ORDER BY total DESC
    `, params);
  }

  /**
   * Research output grouped by faculty academic rank.
   * Ranks with zero proposals are excluded (no LEFT JOIN needed — an empty
   * rank produces nothing useful in a bar chart).
   */
  byRank(extraWhere, params) {
    return this.rows(`
      SELECT
        COALESCE(NULLIF(f.academic_rank, ''), 'Unknown') AS rank,
        COUNT(rp.id)                                                               AS total,
        SUM(rp.stage = 'completed')                                                AS completed,
        SUM(rp.stage = 'approved')                                                 AS approved,
        SUM(rp.stage IN('submitted','research_hearing','in_house_review', 'review_completed', 'deferred'))          AS pending,
        ROUND(100.0 * SUM(rp.stage = 'completed') / NULLIF(COUNT(rp.id), 0), 1)   AS completion_rate
      FROM faculty f
      JOIN departments d ON d.id = f.department_id
      LEFT JOIN research_proposals rp ON rp.instructor_id = f.id ${extraWhere}
      GROUP BY f.academic_rank
      ORDER BY total DESC
    `, params);
  }

  /**
   * Research output grouped by college/school — the presenter's school,
   * falling back to the proponent's department college (COLLEGE_EXPR).
   */
  byCollege(extraWhere, params) {
    return this.rows(`
      SELECT
        COALESCE(${COLLEGE_EXPR}, 'Unknown') AS college,
        COUNT(rp.id)                                                               AS total,
        SUM(rp.stage = 'completed')                                                AS completed,
        SUM(rp.stage = 'approved')                                                 AS approved,
        SUM(rp.stage IN('submitted','research_hearing','in_house_review', 'review_completed', 'deferred'))          AS pending,
        ROUND(100.0 * SUM(rp.stage = 'completed') / NULLIF(COUNT(rp.id), 0), 1)   AS completion_rate,
        SUM(NULLIF(rp.budget, 0))                                                  AS total_budget
      FROM departments d
      LEFT JOIN faculty f  ON f.department_id = d.id
      LEFT JOIN research_proposals rp ON rp.instructor_id = f.id ${extraWhere}
      WHERE d.name != 'Unassigned'
      GROUP BY college
      ORDER BY total DESC
    `, params);
  }

  /**
   * Funding already received per DOST Survey category (proposal_dost_entries
   * .source_of_funding), across every presenter/co-author entry on file —
   * distinct from the forward-looking research-potential tags on
   * research_proposals, which are a manual, separate concept.
   */
  fundingBySource(where, params) {
    return this.rows(`
      SELECT pde.source_of_funding AS source,
             COUNT(DISTINCT pde.proposal_id) AS proposal_count,
             SUM(CASE pde.source_of_funding
                   WHEN 'institution'    THEN pde.funding_amount_institution
                   WHEN 'other_gov'      THEN pde.funding_amount_other_gov
                   WHEN 'private'        THEN pde.funding_amount_private
                   WHEN 'foreign'        THEN pde.funding_amount_foreign
                   WHEN 'other_sources'  THEN pde.funding_amount_other_sources
                 END) AS total_amount
        FROM proposal_dost_entries pde
        JOIN research_proposals rp ON rp.id = pde.proposal_id
        JOIN faculty f ON rp.instructor_id = f.id
        JOIN departments d ON f.department_id = d.id
       WHERE pde.source_of_funding IS NOT NULL AND ${where}
       GROUP BY pde.source_of_funding
       ORDER BY proposal_count DESC
    `, params);
  }

  /** Publication counts grouped by their primary indexing classification. */
  publicationsByIndex(query, scope = UNSCOPED) {
    const { where, params } = publicationFilters(query, scope);
    return this.rows(`
      SELECT
        CASE
          WHEN p.index_type LIKE '%web_of_science%' AND p.index_type LIKE '%scopus%' THEN 'Scopus + WoS'
          WHEN p.index_type LIKE '%web_of_science%' THEN 'Web of Science'
          WHEN p.index_type LIKE '%scopus%'         THEN 'Scopus'
          WHEN p.index_type LIKE '%aci%'            THEN 'ACI'
          WHEN FIND_IN_SET('peer_reviewed_journal', p.index_type) > 0 THEN 'Peer Reviewed Journal'
          ELSE 'Non-indexed'
        END AS index_label,
        COUNT(*) AS count
      FROM publications p
      JOIN faculty f ON f.id = p.instructor_id
      LEFT JOIN departments d ON d.id = f.department_id
      WHERE ${where}
      GROUP BY index_label
      ORDER BY count DESC
    `, params);
  }

  /** Publications submitted per year, for a trend sparkline. */
  publicationsByYear(query, scope = UNSCOPED) {
    const { where, params } = publicationFilters(query, scope, { temporal: false });
    return this.rows(`
      SELECT p.publication_year AS year, COUNT(*) AS count
      FROM publications p
      JOIN faculty f ON f.id = p.instructor_id
      LEFT JOIN departments d ON d.id = f.department_id
      WHERE ${where} AND p.publication_year IS NOT NULL
      GROUP BY p.publication_year
      ORDER BY publication_year DESC
      LIMIT 10
    `, params);
  }

  /** Published-work counts grouped by faculty academic rank, for a given year (optional). */
  publicationsByRank(query, scope = UNSCOPED) {
    const { where, params } = publicationFilters(query, scope);
    return this.rows(`
      SELECT
        COALESCE(NULLIF(f.academic_rank,''),'Unknown') AS rank,
        COUNT(*) AS count
      FROM publications p
      JOIN faculty f ON f.id = p.instructor_id
      LEFT JOIN departments d ON d.id = f.department_id
      WHERE ${where}
      GROUP BY f.academic_rank
      ORDER BY count DESC
    `, params);
  }

  /** Published-work counts grouped by EVSU campus, for a given year (optional). */
  publicationsByCampus(query, scope = UNSCOPED) {
    const { where, params } = publicationFilters(query, scope);
    return this.rows(`
      SELECT
        COALESCE(NULLIF(f.campus,''),'Unknown') AS campus,
        COUNT(*) AS count
      FROM publications p
      JOIN faculty f ON f.id = p.instructor_id
      LEFT JOIN departments d ON d.id = f.department_id
      WHERE ${where}
      GROUP BY f.campus
      ORDER BY count DESC
    `, params);
  }

  /** Published-work counts grouped by college/school, for a given year (optional). */
  publicationsByCollege(query, scope = UNSCOPED) {
    const { where, params } = publicationFilters(query, scope);
    return this.rows(`
      SELECT
        COALESCE(NULLIF(d.college,''),'Unknown') AS college,
        COUNT(*) AS count
      FROM publications p
      JOIN faculty f ON f.id = p.instructor_id
      JOIN departments d ON d.id = f.department_id
      WHERE ${where}
      GROUP BY d.college
      ORDER BY count DESC
    `, params);
  }

  /** Proposals whose end date has passed while still approved/ongoing. */
  overdueCount(scope = UNSCOPED) {
    const s = scope('instructor_id');
    return this.value(`
      SELECT COUNT(*) AS c FROM research_proposals
      WHERE deleted_at IS NULL AND stage IN ('approved','ongoing') AND end_date IS NOT NULL AND end_date < CURDATE() AND ${s.sql}
    `, s.params);
  }

  completedCount(scope = UNSCOPED) {
    const s = scope('instructor_id');
    return this.value(`SELECT COUNT(*) AS c FROM research_proposals WHERE deleted_at IS NULL AND stage = 'completed' AND ${s.sql}`, s.params);
  }

  publishedCount(scope = UNSCOPED) {
    const { where, params } = publicationFilters({}, scope);
    return this.value(`SELECT COUNT(*) AS c FROM publications p WHERE ${where}`, params);
  }

  /** Distinct proposals that led to an active policy citation. */
  policyLinkedCount(scope = UNSCOPED) {
    const s = scope('prp.instructor_id');
    return this.value(`
      SELECT COUNT(DISTINCT pol.source_proposal_id) AS c FROM policies pol
        JOIN research_proposals prp ON prp.id = pol.source_proposal_id
      WHERE pol.deleted_at IS NULL AND prp.deleted_at IS NULL AND ${s.sql}
    `, s.params);
  }

  techTransferByStage(scope = UNSCOPED) {
    const s = scope('instructor_id');
    return this.rows(
      `SELECT stage, COUNT(*) AS count FROM tech_transfers
        WHERE deleted_at IS NULL AND verification_status = 'verified' AND ${s.sql} GROUP BY stage`,
      s.params
    );
  }

  commercializationByStage(scope = UNSCOPED) {
    const s = scope('instructor_id');
    return this.rows(
      `SELECT stage, COUNT(*) AS count FROM commercialization_records
        WHERE deleted_at IS NULL AND verification_status = 'verified' AND ${s.sql} GROUP BY stage`,
      s.params
    );
  }

  /** Top 10 faculty by publication count. */
  topPublishers(query, scope = UNSCOPED) {
    const { where, params } = publicationFilters(query, scope);
    return this.rows(`
      SELECT
        TRIM(CONCAT(COALESCE(f.first_name,''), ' ', COALESCE(f.last_name,''))) AS name,
        d.name AS department,
        COUNT(*) AS publications
      FROM publications p
      JOIN faculty f ON f.id = p.instructor_id
      JOIN departments d ON d.id = f.department_id
      WHERE ${where}
      GROUP BY p.instructor_id
      ORDER BY publications DESC
      LIMIT 10
    `, params);
  }

  /** Faculty publications from January to June (Mid-Year). */
  facultyPublicationsMidYear(filterOrYear, scope = UNSCOPED) {
    const s = scope('p.instructor_id');
    const opts = typeof filterOrYear === 'object' && filterOrYear !== null
      ? filterOrYear
      : { year: filterOrYear };

    const { year, dateFrom, dateTo, quarter, department, campus } = opts;
    const conditions = ["p.deleted_at IS NULL", "p.status = 'completed'", s.sql];
    const params = [...s.params];

    if (dateFrom) {
      conditions.push('COALESCE(p.publication_date, p.created_at) >= ?');
      params.push(dateFrom);
    }
    if (dateTo) {
      conditions.push('COALESCE(p.publication_date, p.created_at) <= ?');
      params.push(dateTo);
    }

    if (quarter && quarter !== 'all') {
      if (quarter === 'midyear') {
        conditions.push('MONTH(COALESCE(p.publication_date, p.created_at)) BETWEEN 1 AND 6');
      } else if (quarter === '1') {
        conditions.push('MONTH(COALESCE(p.publication_date, p.created_at)) BETWEEN 1 AND 3');
      } else if (quarter === '2') {
        conditions.push('MONTH(COALESCE(p.publication_date, p.created_at)) BETWEEN 4 AND 6');
      } else if (quarter === '3') {
        conditions.push('MONTH(COALESCE(p.publication_date, p.created_at)) BETWEEN 7 AND 9');
      } else if (quarter === '4') {
        conditions.push('MONTH(COALESCE(p.publication_date, p.created_at)) BETWEEN 10 AND 12');
      }
    } else if (!dateFrom && !dateTo) {
      // Default: January to June (Mid-Year)
      conditions.push('MONTH(COALESCE(p.publication_date, p.created_at)) BETWEEN 1 AND 6');
    }

    if (year && year !== 'all') {
      conditions.push('(p.publication_year = ? OR YEAR(COALESCE(p.publication_date, p.created_at)) = ?)');
      params.push(Number(year), Number(year));
    }
    if (department) {
      conditions.push('d.name = ?');
      params.push(department);
    }
    if (campus) {
      conditions.push('f.campus = ?');
      params.push(campus);
    }

    return this.rows(`
      SELECT
        p.id AS publication_id,
        p.title,
        p.publication_type,
        p.journal_name,
        p.volume_no,
        p.issue_no,
        p.publisher,
        p.index_type,
        p.status,
        p.publication_status,
        p.verification_status,
        p.publication_year,
        p.publication_date,
        p.url,
        COALESCE(p.publication_date, p.created_at) AS effective_date,
        MONTH(COALESCE(p.publication_date, p.created_at)) AS publication_month,
        f.id AS instructor_id,
        f.first_name,
        f.last_name,
        f.photo,
        f.campus,
        f.academic_rank,
        d.id AS department_id,
        d.name AS department,
        d.code AS department_code,
        d.college
      FROM publications p
      JOIN faculty f ON f.id = p.instructor_id
      LEFT JOIN departments d ON d.id = f.department_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY COALESCE(p.publication_date, p.created_at) DESC, f.last_name ASC, f.first_name ASC
    `, params);
  }
}

module.exports = new ReportRepository();
