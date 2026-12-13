const { BaseRepository } = require('../data/BaseRepository');
const { CAMPUS_EXPR } = require('../domain/proposalFilters');

const OPEN_DEADLINE = "rp.stage IN ('approved','ongoing','suspended') AND rp.status <> 'completed' AND COALESCE(rp.progress_percent, 0) < 100";
const PENDING_EVALUATION = "rp.stage IN ('approved','ongoing','completed') AND NOT EXISTS (SELECT 1 FROM research_evaluations e WHERE e.proposal_id = rp.id)";

// The evaluation half of a monitoring row. Kept as correlated subqueries
// rather than a GROUP BY join: a submission can carry several rounds of scored
// reviews plus the chair's unscored decisions, and folding those into the main
// query's grouping would multiply the progress counts against them.
//
// `is_panel_decision = 0` isolates the individual scored reviews from
// migration 042 — the chair's decision row carries no score of its own.
const SCORE_SELECT = `
      (SELECT ROUND(AVG(r.total_score), 1) FROM reviews r
        WHERE r.proposal_id = rp.id AND r.is_panel_decision = 0 AND r.total_score IS NOT NULL) AS avg_score,
      (SELECT COUNT(*) FROM reviews r
        WHERE r.proposal_id = rp.id AND r.is_panel_decision = 0 AND r.total_score IS NOT NULL) AS scored_reviews,
      (SELECT COUNT(*) FROM review_assignments ra
        WHERE ra.proposal_id = rp.id AND ra.status = 'pending') AS pending_reviews,
      (SELECT COUNT(*) FROM review_assignments ra WHERE ra.proposal_id = rp.id) AS panel_size`;

/** Cross-track oversight queries over research_proposals. */
class MonitoringRepository extends BaseRepository {
  constructor() {
    super('research_proposals');
  }

  count(where, params) {
    return this.value(
      `SELECT COUNT(*) AS total
         FROM research_proposals rp
         JOIN faculty f ON f.id = rp.instructor_id
         JOIN departments d ON d.id = f.department_id
        ${where}`,
      params
    );
  }

  findPage(where, params, { perPage, offset }) {
    return this.rows(
      `SELECT rp.id, rp.reference_code, rp.title, rp.submission_type, rp.stage, rp.status,
              rp.future_plan_pathways,
              rp.cycle_year, rp.quarter, rp.progress_percent, rp.budget,
              rp.submitted_at, rp.stage_changed_at, rp.approved_at, rp.completed_at, rp.end_date,
              ${CAMPUS_EXPR} AS campus,
              f.id AS faculty_id, f.first_name, f.last_name, f.photo,
              d.name AS department,
              DATEDIFF(NOW(), COALESCE(rp.stage_changed_at, rp.submitted_at, rp.created_at)) AS days_in_stage,
              (SELECT MAX(pu.created_at) FROM progress_updates pu WHERE pu.proposal_id = rp.id) AS last_progress_at,
              (SELECT COUNT(*)           FROM progress_updates pu WHERE pu.proposal_id = rp.id) AS progress_updates,
              ${SCORE_SELECT}
         FROM research_proposals rp
         JOIN faculty f ON f.id = rp.instructor_id
         JOIN departments d ON d.id = f.department_id
        ${where}
        ORDER BY rp.stage_changed_at IS NULL, rp.stage_changed_at DESC, rp.id DESC
        ${perPage ? 'LIMIT ? OFFSET ?' : ''}`,
      perPage ? [...params, perPage, offset] : params
    );
  }

  totals(where, params, staleDays) {
    // A logged 0% counts as reported progress. New records also default to 0%.
    return this.row(
      `SELECT COUNT(*) AS total,
              SUM(rp.submission_type = 'proposal' AND rp.stage <> 'completed' AND rp.status <> 'completed' AND COALESCE(rp.progress_percent, 0) < 100) AS proposals,
              SUM(rp.submission_type = 'complete_paper' OR ((rp.submission_type = 'proposal' OR rp.submission_type IS NULL) AND (rp.stage = 'completed' OR rp.status = 'completed' OR rp.progress_percent >= 100))) AS complete_papers,
              SUM(rp.stage IN ('submitted','research_hearing','in_house_review', 'review_completed', 'deferred')) AS in_review,
              SUM(rp.stage = 'ongoing')   AS ongoing,
              SUM(rp.stage = 'completed') AS completed,
              SUM(${OPEN_DEADLINE} AND rp.end_date < CURDATE()) AS overdue,
              SUM(${PENDING_EVALUATION}) AS pending_evaluation,
              SUM(rp.stage IN ('submitted','research_hearing','in_house_review', 'review_completed', 'deferred')
                  AND DATEDIFF(NOW(), COALESCE(rp.stage_changed_at, rp.submitted_at, rp.created_at)) > ?) AS stale,
              ROUND(AVG(CASE
                WHEN rp.progress_percent > 0 OR EXISTS (
                  SELECT 1 FROM progress_updates pu WHERE pu.proposal_id = rp.id
                ) THEN rp.progress_percent
              END), 0) AS avg_progress
         FROM research_proposals rp
         JOIN faculty f ON f.id = rp.instructor_id
         JOIN departments d ON d.id = f.department_id
        ${where}`,
      [staleDays, ...params]
    );
  }

  countsByStage(where, params) {
    return this.rows(
      `SELECT rp.stage, rp.submission_type, COUNT(*) AS count
         FROM research_proposals rp
         JOIN faculty f ON f.id = rp.instructor_id
         JOIN departments d ON d.id = f.department_id
        ${where}
        GROUP BY rp.stage, rp.submission_type`,
      params
    );
  }

  /**
   * Deliberately unfiltered: the cycle dropdown has to keep offering every
   * cycle, including the ones the current filter excludes.
   */
  distinctCycleYears() {
    return this.rows(
      `SELECT DISTINCT cycle_year FROM research_proposals
        WHERE cycle_year IS NOT NULL AND deleted_at IS NULL
        ORDER BY cycle_year DESC`
    );
  }

  distinctLocations() {
    return this.rows(
      `SELECT DISTINCT ${CAMPUS_EXPR} AS campus, d.name AS department
         FROM research_proposals rp
         JOIN faculty f ON f.id = rp.instructor_id
         JOIN departments d ON d.id = f.department_id
        WHERE rp.deleted_at IS NULL`
    );
  }

  recentProjects({ deadlines = false } = {}) {
    const condition = deadlines
      ? `${OPEN_DEADLINE} AND rp.end_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 30 DAY)`
      : 'rp.submitted_at IS NOT NULL';
    const order = deadlines ? 'rp.end_date ASC' : 'rp.submitted_at DESC';
    return this.rows(
      `SELECT rp.id, rp.title, rp.end_date, rp.submitted_at, rp.stage, rp.progress_percent
         FROM research_proposals rp WHERE rp.deleted_at IS NULL AND ${condition}
        ORDER BY ${order}, rp.id DESC LIMIT 5`
    );
  }
}

module.exports = new MonitoringRepository();
module.exports.OPEN_DEADLINE = OPEN_DEADLINE;
module.exports.PENDING_EVALUATION = PENDING_EVALUATION;
