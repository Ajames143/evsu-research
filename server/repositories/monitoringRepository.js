const { BaseRepository } = require('../data/BaseRepository');
const { escapeLike } = require('../core/filters');
const { CAMPUS_EXPR, DISPLAY_STAGE_EXPR, RESEARCH_STATUS_EXPR, LINKED_PRESENTATIONS, MONITORING_PROGRESS_EXPR, FINISHED_PAPER_EXPR } = require('../domain/proposalFilters');
const { FOLLOW_UP_STATE_SQL, LATEST_FINDING_SQL } = require('../domain/evaluationFollowUp');

const OPEN_DEADLINE = "rp.stage IN ('approved','ongoing','suspended') AND rp.status <> 'completed' AND COALESCE(rp.progress_percent, 0) < 100";
// Finished complete papers are not evaluated, so they never wait on the officer.
const PENDING_EVALUATION = `rp.stage IN ('approved','ongoing','completed') AND NOT ${FINISHED_PAPER_EXPR}
  AND NOT EXISTS (SELECT 1 FROM research_evaluations e WHERE e.proposal_id = rp.id)`;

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

  findPage(where, params, { perPage, offset, orderById = false, presentationSearch }) {
    const order = orderById ? 'rp.id ASC' : 'rp.stage_changed_at IS NULL, rp.stage_changed_at DESC, rp.id DESC';
    const presentationTitle = presentationSearch === undefined ? '' : `
      (SELECT dr.title ${LINKED_PRESENTATIONS} AND dr.instructor_id = rp.instructor_id
       ORDER BY ${presentationSearch ? '(dr.title LIKE ?) DESC, ' : ''}dr.event_date DESC, dr.id DESC
       LIMIT 1) AS presentation_title,`;
    const bindings = presentationSearch ? [`%${escapeLike(presentationSearch)}%`, ...params] : params;
    return this.rows(
      `SELECT rp.id, rp.reference_code, rp.title, rp.submission_type, rp.stage, rp.status,
              ${presentationTitle}
              ${DISPLAY_STAGE_EXPR} AS display_stage,
              ${RESEARCH_STATUS_EXPR} AS research_status,
              rp.future_plan_pathways,
              rp.cycle_year, rp.quarter, ${MONITORING_PROGRESS_EXPR} AS progress_percent, rp.budget,
              rp.submitted_at, rp.stage_changed_at, rp.approved_at, rp.completed_at, rp.end_date,
              ${CAMPUS_EXPR} AS campus,
              f.id AS faculty_id, f.first_name, f.last_name, f.photo,
              d.name AS department,
              DATEDIFF(NOW(), COALESCE(rp.stage_changed_at, rp.submitted_at, rp.created_at)) AS days_in_stage,
              (SELECT MAX(pu.created_at) FROM progress_updates pu WHERE pu.proposal_id = rp.id) AS last_progress_at,
              (SELECT COUNT(*)           FROM progress_updates pu WHERE pu.proposal_id = rp.id) AS progress_updates,
              ${LATEST_FINDING_SQL} AS latest_finding,
              ${FOLLOW_UP_STATE_SQL} AS follow_up_state,
              (SELECT e.follow_up_due FROM research_evaluations e
                WHERE e.proposal_id = rp.id ORDER BY e.id DESC LIMIT 1) AS follow_up_due,
              ${SCORE_SELECT}
         FROM research_proposals rp
         JOIN faculty f ON f.id = rp.instructor_id
         JOIN departments d ON d.id = f.department_id
        ${where}
        ORDER BY ${order}
        ${perPage ? 'LIMIT ? OFFSET ?' : ''}`,
      perPage ? [...bindings, perPage, offset] : bindings
    );
  }

  totals(where, params, staleDays) {
    // A logged 0% counts as reported progress. New records also default to 0%.
    return this.row(
      `SELECT COUNT(*) AS total,
              SUM(COALESCE(rp.submission_type, 'proposal') = 'proposal') AS proposals,
              SUM(rp.submission_type = 'complete_paper') AS complete_papers,
              SUM(rp.stage IN ('submitted','research_hearing','in_house_review', 'review_completed', 'deferred')) AS in_review,
              SUM(rp.stage = 'ongoing')   AS ongoing,
              SUM(rp.stage = 'completed') AS completed,
              SUM(${OPEN_DEADLINE} AND rp.end_date < CURDATE()) AS overdue,
              SUM(${PENDING_EVALUATION}) AS pending_evaluation,
              SUM(rp.stage IN ('submitted','research_hearing','in_house_review', 'review_completed', 'deferred')
                  AND DATEDIFF(NOW(), COALESCE(rp.stage_changed_at, rp.submitted_at, rp.created_at)) > ?) AS stale,
              ROUND(AVG(CASE
                WHEN (${MONITORING_PROGRESS_EXPR}) > 0 OR EXISTS (
                  SELECT 1 FROM progress_updates pu WHERE pu.proposal_id = rp.id
                ) THEN ${MONITORING_PROGRESS_EXPR}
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
      `SELECT ${DISPLAY_STAGE_EXPR} AS stage, rp.submission_type, COUNT(*) AS count
         FROM research_proposals rp
         JOIN faculty f ON f.id = rp.instructor_id
         JOIN departments d ON d.id = f.department_id
        ${where}
        GROUP BY 1, rp.submission_type`,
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
