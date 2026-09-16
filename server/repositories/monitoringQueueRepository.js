const { BaseRepository } = require('../data/BaseRepository');
const { VERIFIABLE_TYPES } = require('../domain/verification');

/**
 * One query per Monitoring Queue rule (domain/monitoringQueue.js). Every query
 * returns the same shape — reason, record_type, record_id, title, days, detail,
 * faculty — so the service can merge them. Thresholds arrive as parameters.
 */

const PROPOSAL_FROM = `
  FROM research_proposals rp
  JOIN faculty f ON f.id = rp.instructor_id
  LEFT JOIN departments d ON d.id = f.department_id`;

const PROPOSAL_COLUMNS = `'proposal' AS record_type, rp.id AS record_id, rp.title,
  f.id AS faculty_id, f.first_name, f.last_name, d.name AS department`;

class MonitoringQueueRepository extends BaseRepository {
  constructor() {
    super(null);
  }

  /** Approved or ongoing work whose end date has passed. */
  overdueCompletion() {
    return this.rows(
      `SELECT 'overdue_completion' AS reason, ${PROPOSAL_COLUMNS},
              DATEDIFF(CURDATE(), rp.end_date) AS days, NULL AS detail
       ${PROPOSAL_FROM}
       WHERE rp.deleted_at IS NULL AND rp.stage IN ('approved', 'ongoing')
         AND rp.end_date IS NOT NULL AND rp.end_date < CURDATE()`
    );
  }

  /** Open milestones past their due date, on work that is still live. */
  overdueMilestones() {
    return this.rows(
      `SELECT 'overdue_milestone' AS reason, ${PROPOSAL_COLUMNS},
              DATEDIFF(CURDATE(), m.due_date) AS days, m.title AS detail
       FROM proposal_milestones m
       JOIN research_proposals rp ON rp.id = m.proposal_id
       JOIN faculty f ON f.id = rp.instructor_id
       LEFT JOIN departments d ON d.id = f.department_id
       WHERE m.deleted_at IS NULL AND rp.deleted_at IS NULL
         AND m.status <> 'done' AND m.due_date < CURDATE()
         AND rp.stage IN ('approved', 'ongoing')`
    );
  }

  /** Ongoing work with no progress update (or none since it started) in `days`. */
  noProgressUpdate(days) {
    return this.rows(
      `SELECT * FROM (
         SELECT 'no_progress_update' AS reason, ${PROPOSAL_COLUMNS},
                DATEDIFF(NOW(), COALESCE(
                  (SELECT MAX(pu.created_at) FROM progress_updates pu WHERE pu.proposal_id = rp.id),
                  rp.stage_changed_at, rp.approved_at, rp.updated_at)) AS days,
                NULL AS detail
         ${PROPOSAL_FROM}
         WHERE rp.deleted_at IS NULL AND rp.stage = 'ongoing'
       ) q WHERE q.days > ?`,
      [days]
    );
  }

  /** Completed proposals with no complete paper linked to them (migration 081). */
  completedNoPaper() {
    return this.rows(
      `SELECT 'completed_no_paper' AS reason, ${PROPOSAL_COLUMNS},
              DATEDIFF(NOW(), COALESCE(rp.completed_at, rp.stage_changed_at, rp.updated_at)) AS days,
              NULL AS detail
       ${PROPOSAL_FROM}
       WHERE rp.deleted_at IS NULL AND rp.submission_type = 'proposal' AND rp.stage = 'completed'
         AND NOT EXISTS (
           SELECT 1 FROM research_proposals cp
            WHERE cp.deleted_at IS NULL AND cp.submission_type = 'complete_paper'
              AND cp.stage <> 'draft' AND cp.parent_proposal_id = rp.id)`
    );
  }

  /** Complete papers accepted `days` ago with nothing disseminated since. */
  reviewedNoPublication(days) {
    return this.rows(
      `SELECT * FROM (
         SELECT 'reviewed_no_publication' AS reason, ${PROPOSAL_COLUMNS},
                DATEDIFF(NOW(), COALESCE(rp.approved_at, rp.completed_at, rp.stage_changed_at)) AS days,
                NULL AS detail
         ${PROPOSAL_FROM}
         WHERE rp.deleted_at IS NULL AND rp.submission_type = 'complete_paper'
           AND rp.stage IN ('approved', 'ongoing', 'completed')
           AND COALESCE(rp.is_published_study, 0) = 0
           AND NOT EXISTS (
             SELECT 1 FROM publications p
              WHERE p.deleted_at IS NULL AND p.proposal_id IN (rp.id, rp.parent_proposal_id))
           AND NOT EXISTS (
             SELECT 1 FROM dissemination_records dr
              WHERE dr.deleted_at IS NULL AND dr.proposal_id IN (rp.id, rp.parent_proposal_id))
       ) q WHERE q.days > ?`,
      [days]
    );
  }

  /** Research flagged as transferable whose transfer case (if any) has gone quiet. */
  techTransferIdle(days) {
    return this.rows(
      `SELECT * FROM (
         SELECT 'tech_transfer_idle' AS reason, ${PROPOSAL_COLUMNS},
                DATEDIFF(NOW(), COALESCE(
                  (SELECT MAX(tt.updated_at) FROM tech_transfers tt
                    WHERE tt.proposal_id = rp.id AND tt.deleted_at IS NULL),
                  rp.updated_at)) AS days,
                NULL AS detail
         ${PROPOSAL_FROM}
         WHERE rp.deleted_at IS NULL AND rp.tech_transfer_potential = 1
       ) q WHERE q.days > ?`,
      [days]
    );
  }

  /** Submissions waiting on the office at a review stage. */
  reviewStalled(days) {
    return this.rows(
      `SELECT * FROM (
         SELECT 'review_stalled' AS reason, ${PROPOSAL_COLUMNS},
                DATEDIFF(NOW(), COALESCE(rp.stage_changed_at, rp.submitted_at, rp.created_at)) AS days,
                rp.stage AS detail
         ${PROPOSAL_FROM}
         WHERE rp.deleted_at IS NULL AND rp.stage IN ('submitted', 'research_hearing', 'in_house_review', 'review_completed', 'deferred')
       ) q WHERE q.days > ?`,
      [days]
    );
  }

  /** Faculty who missed the due date of the open update cycle (migration 080). */
  updateCycleOverdue() {
    return this.rows(
      `SELECT 'update_cycle_overdue' AS reason, 'faculty' AS record_type, f.id AS record_id,
              CONCAT(f.first_name, ' ', f.last_name) AS title,
              f.id AS faculty_id, f.first_name, f.last_name, d.name AS department,
              DATEDIFF(CURDATE(), uc.due_on) AS days, uc.name AS detail
         FROM update_cycles uc
         JOIN faculty f
         JOIN users u ON u.id = f.user_id AND u.role = 'faculty' AND u.is_active = 1 AND u.deleted_at IS NULL
         LEFT JOIN departments d ON d.id = f.department_id
        WHERE uc.closed_at IS NULL AND uc.due_on < CURDATE()
          AND NOT EXISTS (SELECT 1 FROM update_cycle_submissions s
                           WHERE s.cycle_id = uc.id AND s.faculty_id = f.id)`
    );
  }

  /**
   * Faculty-reported records in a verification state for longer than `days`.
   * For verification counts from the last edit; returned counts from the return.
   */
  verificationBacklog(status, reason, days) {
    const since = status === 'returned' ? 'COALESCE(r.verified_at, r.updated_at)' : 'r.updated_at';
    const parts = Object.entries(VERIFIABLE_TYPES).map(([type, { table, titleColumn, label }]) => `
      SELECT '${reason}' AS reason, '${type}' AS record_type, r.id AS record_id, r.${titleColumn} AS title,
             f.id AS faculty_id, f.first_name, f.last_name, d.name AS department,
             DATEDIFF(NOW(), ${since}) AS days, '${label}' AS detail
        FROM ${table} r
        JOIN faculty f ON f.id = r.instructor_id
        LEFT JOIN departments d ON d.id = f.department_id
       WHERE r.deleted_at IS NULL AND r.verification_status = ?`);
    return this.rows(
      `SELECT * FROM (${parts.join(' UNION ALL ')}) q WHERE q.days > ?`,
      [...parts.map(() => status), days]
    );
  }
}

module.exports = new MonitoringQueueRepository();
