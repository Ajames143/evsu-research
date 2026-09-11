const { BaseRepository } = require('../data/BaseRepository');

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
      JOIN faculty i ON rp.instructor_id = i.id
      JOIN departments d ON i.department_id  = d.id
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
          JOIN faculty i ON rp.instructor_id = i.id
          JOIN departments d ON i.department_id = d.id
         WHERE r.is_panel_decision = 0 AND r.total_score IS NOT NULL AND ${where}
         GROUP BY r.proposal_id
      ) panel
    `, params);
  }

  countFaculty() {
    return this.value('SELECT COUNT(*) AS total FROM faculty');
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
             SUM(rp.stage IN('submitted','research_hearing','in_house_review'))  AS pending,
             ROUND(100.0 * SUM(rp.stage='completed') / NULLIF(COUNT(rp.id),0), 1) AS rate,
             SUM(NULLIF(rp.budget,0))                       AS total_budget
      FROM departments d
      LEFT JOIN faculty i  ON i.department_id = d.id
      LEFT JOIN research_proposals rp ON rp.instructor_id = i.id ${extraWhere}
      GROUP BY d.id ORDER BY total DESC
    `, params);
  }

  byStage() {
    return this.rows(
      'SELECT stage, COUNT(*) AS count FROM research_proposals WHERE deleted_at IS NULL GROUP BY stage'
    );
  }

  monthlyTrend(year) {
    return this.rows(`
      SELECT MONTH(created_at) AS month, COUNT(*) AS submissions
      FROM research_proposals
      WHERE deleted_at IS NULL AND YEAR(created_at) = ?
      GROUP BY month ORDER BY month
    `, [year]);
  }

  budgetDistribution() {
    return this.row(`
      SELECT
        SUM(budget > 0 AND budget < 100000)           AS below_100k,
        SUM(budget >= 100000 AND budget < 200000)     AS b100k_200k,
        SUM(budget >= 200000 AND budget < 500000)     AS b200k_500k,
        SUM(budget >= 500000)                         AS above_500k
      FROM research_proposals WHERE deleted_at IS NULL
    `);
  }

  byYear() {
    return this.rows(
      'SELECT YEAR(created_at) AS year, COUNT(*) AS count FROM research_proposals WHERE deleted_at IS NULL GROUP BY year ORDER BY year DESC'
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
      JOIN faculty i ON rp.instructor_id = i.id
      JOIN departments d ON i.department_id  = d.id
      WHERE ${where}
    `, params);
  }

  stalledProposals(where, params, thresholdDays) {
    return this.rows(`
      SELECT
        rp.id, rp.title, rp.stage,
        i.first_name, i.last_name,
        d.name AS department,
        DATEDIFF(NOW(), rp.submitted_at) AS days_pending
      FROM research_proposals rp
      JOIN faculty i ON rp.instructor_id = i.id
      JOIN departments d ON i.department_id = d.id
      WHERE ${where} AND DATEDIFF(NOW(), rp.submitted_at) > ?
      ORDER BY days_pending DESC
      LIMIT 20
    `, [...params, thresholdDays]);
  }

  exportSummary(where, params) {
    return this.row(`
      SELECT
        COUNT(*)                        AS total,
        ROUND(
          100.0 * SUM(rp.stage IN('approved','completed','ongoing'))
          / NULLIF(COUNT(*),0), 1
        ) AS approval_rate,
        ROUND(AVG(NULLIF(rp.budget,0))) AS avg_budget,
        ROUND(AVG(
          CASE WHEN rp.start_date IS NOT NULL AND rp.end_date IS NOT NULL
               THEN DATEDIFF(rp.end_date, rp.start_date) END
        )) AS avg_duration_days,
        ROUND(AVG(
          CASE WHEN rp.submitted_at IS NOT NULL AND rp.approved_at IS NOT NULL
               THEN DATEDIFF(rp.approved_at, rp.submitted_at) END
        )) AS avg_review_days,
        ROUND(AVG(
          CASE WHEN rp.approved_at IS NOT NULL AND rp.end_date IS NOT NULL
               THEN DATEDIFF(rp.end_date, rp.approved_at) END
        )) AS avg_completion_days
      FROM research_proposals rp
      JOIN faculty i ON rp.instructor_id = i.id
      JOIN departments d ON i.department_id  = d.id
      WHERE ${where}
    `, params);
  }

  exportProposals(where, params) {
    return this.rows(`
      SELECT
        rp.title, rp.stage, rp.budget, rp.funding_source,
        rp.start_date, rp.end_date, rp.created_at, rp.submitted_at, rp.approved_at,
        i.first_name, i.last_name,
        d.name AS department
      FROM research_proposals rp
      JOIN faculty i ON rp.instructor_id = i.id
      JOIN departments d ON i.department_id = d.id
      WHERE ${where}
      ORDER BY rp.created_at DESC
      LIMIT 5000
    `, params);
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
   * Research output (proposals submitted + completed) grouped by EVSU campus.
   * Uses faculty.campus which was added in migration 026; falls back to
   * 'Unknown' for any faculty record that has no campus set.
   */
  byCampus(extraWhere, params) {
    return this.rows(`
      SELECT
        COALESCE(NULLIF(i.campus, ''), 'Unknown') AS campus,
        COUNT(rp.id)                                                               AS total,
        SUM(rp.stage = 'completed')                                                AS completed,
        SUM(rp.stage = 'approved')                                                 AS approved,
        SUM(rp.stage IN('submitted','research_hearing','in_house_review'))          AS pending,
        ROUND(100.0 * SUM(rp.stage = 'completed') / NULLIF(COUNT(rp.id), 0), 1)   AS completion_rate,
        SUM(NULLIF(rp.budget, 0))                                                  AS total_budget
      FROM faculty i
      LEFT JOIN research_proposals rp ON rp.instructor_id = i.id ${extraWhere}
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
        COALESCE(NULLIF(i.academic_rank, ''), 'Unknown') AS rank,
        COUNT(rp.id)                                                               AS total,
        SUM(rp.stage = 'completed')                                                AS completed,
        SUM(rp.stage = 'approved')                                                 AS approved,
        SUM(rp.stage IN('submitted','research_hearing','in_house_review'))          AS pending,
        ROUND(100.0 * SUM(rp.stage = 'completed') / NULLIF(COUNT(rp.id), 0), 1)   AS completion_rate
      FROM faculty i
      LEFT JOIN research_proposals rp ON rp.instructor_id = i.id ${extraWhere}
      GROUP BY i.academic_rank
      ORDER BY total DESC
    `, params);
  }

  /**
   * Research output grouped by college/school (departments.college).
   * The college column has been in the departments table since the baseline
   * schema — no migration required. Groups proposals via the
   * faculty → department → college join chain.
   */
  byCollege(extraWhere, params) {
    return this.rows(`
      SELECT
        COALESCE(NULLIF(d.college, ''), 'Unknown') AS college,
        COUNT(rp.id)                                                               AS total,
        SUM(rp.stage = 'completed')                                                AS completed,
        SUM(rp.stage = 'approved')                                                 AS approved,
        SUM(rp.stage IN('submitted','research_hearing','in_house_review'))          AS pending,
        ROUND(100.0 * SUM(rp.stage = 'completed') / NULLIF(COUNT(rp.id), 0), 1)   AS completion_rate,
        SUM(NULLIF(rp.budget, 0))                                                  AS total_budget
      FROM departments d
      LEFT JOIN faculty i  ON i.department_id = d.id
      LEFT JOIN research_proposals rp ON rp.instructor_id = i.id ${extraWhere}
      WHERE d.name != 'Unassigned'
      GROUP BY d.college
      ORDER BY total DESC
    `, params);
  }

  /**
   * Funding already received per DOST Survey category (proposal_dost_entries
   * .source_of_funding), across every presenter/co-author entry on file —
   * distinct from the forward-looking research-potential tags on
   * research_proposals, which are a manual, separate concept.
   */
  fundingBySource() {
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
       WHERE pde.source_of_funding IS NOT NULL
       GROUP BY pde.source_of_funding
       ORDER BY proposal_count DESC
    `);
  }

  /** Publication counts broken down by index type (Scopus, WoS, ACI, Non-indexed). */
  publicationsByIndex(year) {
    const yearCond = year ? 'AND p.publication_year = ?' : '';
    const yearParam = year ? [year] : [];
    return this.rows(`
      SELECT
        CASE
          WHEN p.index_type LIKE '%web_of_science%' AND p.index_type LIKE '%scopus%' THEN 'Scopus + WoS'
          WHEN p.index_type LIKE '%web_of_science%' THEN 'Web of Science'
          WHEN p.index_type LIKE '%scopus%'         THEN 'Scopus'
          WHEN p.index_type LIKE '%aci%'            THEN 'ACI'
          ELSE 'Non-indexed'
        END AS index_label,
        COUNT(*) AS count
      FROM publications p
      WHERE p.deleted_at IS NULL AND p.status = 'completed' ${yearCond}
      GROUP BY index_label
      ORDER BY count DESC
    `, yearParam);
  }

  /** Publications submitted per year, for a trend sparkline. */
  publicationsByYear() {
    return this.rows(`
      SELECT publication_year AS year, COUNT(*) AS count
      FROM publications
      WHERE deleted_at IS NULL AND status = 'completed' AND publication_year IS NOT NULL
      GROUP BY publication_year
      ORDER BY publication_year DESC
      LIMIT 10
    `);
  }

  /** Published-work counts grouped by faculty academic rank, for a given year (optional). */
  publicationsByRank(year) {
    const yearCond = year ? 'AND p.publication_year = ?' : '';
    const yearParam = year ? [year] : [];
    return this.rows(`
      SELECT
        COALESCE(NULLIF(i.academic_rank,''),'Unknown') AS rank,
        COUNT(*) AS count
      FROM publications p
      JOIN faculty i ON i.id = p.instructor_id
      WHERE p.deleted_at IS NULL AND p.status='completed' ${yearCond}
      GROUP BY i.academic_rank
      ORDER BY count DESC
    `, yearParam);
  }

  /** Published-work counts grouped by EVSU campus, for a given year (optional). */
  publicationsByCampus(year) {
    const yearCond = year ? 'AND p.publication_year = ?' : '';
    const yearParam = year ? [year] : [];
    return this.rows(`
      SELECT
        COALESCE(NULLIF(i.campus,''),'Unknown') AS campus,
        COUNT(*) AS count
      FROM publications p
      JOIN faculty i ON i.id = p.instructor_id
      WHERE p.deleted_at IS NULL AND p.status='completed' ${yearCond}
      GROUP BY i.campus
      ORDER BY count DESC
    `, yearParam);
  }

  /** Published-work counts grouped by college/school, for a given year (optional). */
  publicationsByCollege(year) {
    const yearCond = year ? 'AND p.publication_year = ?' : '';
    const yearParam = year ? [year] : [];
    return this.rows(`
      SELECT
        COALESCE(NULLIF(d.college,''),'Unknown') AS college,
        COUNT(*) AS count
      FROM publications p
      JOIN faculty i ON i.id = p.instructor_id
      JOIN departments d ON d.id = i.department_id
      WHERE p.deleted_at IS NULL AND p.status='completed' ${yearCond}
      GROUP BY d.college
      ORDER BY count DESC
    `, yearParam);
  }

  /** Proposals whose end date has passed while still approved/ongoing. */
  overdueCount() {
    return this.value(`
      SELECT COUNT(*) AS c FROM research_proposals
      WHERE stage IN ('approved','ongoing') AND end_date IS NOT NULL AND end_date < CURDATE()
    `);
  }

  completedCount() {
    return this.value("SELECT COUNT(*) AS c FROM research_proposals WHERE stage = 'completed'");
  }

  publishedCount() {
    return this.value('SELECT COUNT(*) AS c FROM research_proposals WHERE is_published_study = 1');
  }

  /** Distinct proposals that led to an active policy citation. */
  policyLinkedCount() {
    return this.value(`
      SELECT COUNT(DISTINCT source_proposal_id) AS c FROM policies
      WHERE deleted_at IS NULL AND source_proposal_id IS NOT NULL
    `);
  }

  techTransferByStage() {
    return this.rows(
      'SELECT stage, COUNT(*) AS count FROM tech_transfers WHERE deleted_at IS NULL GROUP BY stage'
    );
  }

  commercializationByStage() {
    return this.rows(
      'SELECT stage, COUNT(*) AS count FROM commercialization_records WHERE deleted_at IS NULL GROUP BY stage'
    );
  }

  /** Top 10 faculty by publication count. */
  topPublishers(year) {
    const yearCond = year ? 'AND p.publication_year = ?' : '';
    const yearParam = year ? [year] : [];
    return this.rows(`
      SELECT
        TRIM(CONCAT(COALESCE(f.first_name,''), ' ', COALESCE(f.last_name,''))) AS name,
        d.name AS department,
        COUNT(*) AS publications
      FROM publications p
      JOIN faculty f ON f.id = p.instructor_id
      JOIN departments d ON d.id = f.department_id
      WHERE p.deleted_at IS NULL AND p.status = 'completed' ${yearCond}
      GROUP BY p.instructor_id
      ORDER BY publications DESC
      LIMIT 10
    `, yearParam);
  }
}

module.exports = new ReportRepository();
