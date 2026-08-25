const { BaseRepository } = require('../data/BaseRepository');

/**
 * The daily reminder job's reads.
 *
 * These are scan queries — "what is due, overdue, or stalled today" — that cut
 * across proposals, milestones, ethics and review assignments. They live here
 * rather than in each entity's repository because they belong to the job, not
 * to any one entity: nothing else in the system asks these questions.
 *
 * `reminder_log` is this repository's own table: one row per
 * (type, entity, date), which is what keeps a re-run of the job on the same
 * day from notifying twice.
 */
class ReminderRepository extends BaseRepository {
  constructor() {
    super('reminder_log');
  }

  // ── Dedupe ────────────────────────────────────────────────────────────────

  /** Truthy when this reminder already went out today. */
  findSentToday(reminderType, entityType, entityId) {
    return this.row(
      'SELECT id FROM reminder_log WHERE reminder_type = ? AND entity_type = ? AND entity_id = ? AND reminder_date = CURDATE()',
      [reminderType, entityType, entityId]
    );
  }

  markSent(reminderType, entityType, entityId) {
    return this.run(
      'INSERT IGNORE INTO reminder_log (reminder_type, entity_type, entity_id, reminder_date) VALUES (?, ?, ?, CURDATE())',
      [reminderType, entityType, entityId]
    );
  }

  // ── Milestones ────────────────────────────────────────────────────────────

  findMilestonesDueSoon() {
    return this.rows(
      `SELECT pm.id, pm.title, pm.due_date, pm.proposal_id, rp.title AS proposal_title, u.id AS user_id
     FROM proposal_milestones pm
     JOIN research_proposals rp ON pm.proposal_id = rp.id
     JOIN faculty i ON rp.instructor_id = i.id
     JOIN users u ON i.user_id = u.id
     WHERE pm.status != 'done' AND pm.deleted_at IS NULL
       AND pm.due_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 3 DAY)`
    );
  }

  findOverdueMilestones() {
    return this.rows(
      `SELECT pm.id, pm.title, pm.due_date, pm.proposal_id, rp.title AS proposal_title, u.id AS user_id,
            DATEDIFF(CURDATE(), pm.due_date) AS days_overdue
     FROM proposal_milestones pm
     JOIN research_proposals rp ON pm.proposal_id = rp.id
     JOIN faculty i ON rp.instructor_id = i.id
     JOIN users u ON i.user_id = u.id
     WHERE pm.status != 'done' AND pm.deleted_at IS NULL AND pm.due_date < CURDATE()`
    );
  }

  // ── Call deadlines ────────────────────────────────────────────────────────

  /** Published calls whose deadline lands on one of the countdown days. */
  findCallsAtCountdown(days) {
    return this.rows(
      `SELECT id, cycle_year, quarter, submission_type,
            DATE_FORMAT(deadline_date, '%Y-%m-%d') AS deadline_date,
            DATEDIFF(deadline_date, CURDATE()) AS days_left
     FROM call_schedules
     WHERE is_published = 1 AND deadline_date IS NOT NULL
       AND DATEDIFF(deadline_date, CURDATE()) IN (?)`,
      [days]
    );
  }

  /**
   * Faculty with nothing submitted in this call's window — the people the
   * nudge is actually for. A draft doesn't count: it isn't submitted, so its
   * owner still needs reminding.
   */
  findFacultyWithoutSubmission(cycleYear, quarter, submissionType) {
    return this.rows(
      `SELECT u.id
       FROM faculty i
       JOIN users u ON i.user_id = u.id
       WHERE u.role = 'faculty' AND u.is_active = 1 AND u.deleted_at IS NULL
         AND NOT EXISTS (
           SELECT 1 FROM research_proposals rp
           WHERE rp.instructor_id = i.id AND rp.deleted_at IS NULL
             AND rp.cycle_year = ? AND rp.quarter = ? AND rp.submission_type = ?
             AND rp.stage <> 'draft'
         )`,
      [cycleYear, quarter, submissionType]
    );
  }

  // ── Stalled work ──────────────────────────────────────────────────────────

  findStalledEthicsReviews(minDaysPending) {
    return this.rows(
      `SELECT per.proposal_id, rp.title, DATEDIFF(CURDATE(), per.submission_date) AS days_pending
     FROM proposal_ethics_reviews per
     JOIN research_proposals rp ON per.proposal_id = rp.id
     WHERE per.status = 'pending' AND DATEDIFF(CURDATE(), per.submission_date) >= ?`,
      [minDaysPending]
    );
  }

  findStalledProposals(minDaysInStage) {
    return this.rows(
      `SELECT id, title, stage, DATEDIFF(CURDATE(), stage_changed_at) AS days_in_stage
     FROM research_proposals
     WHERE stage NOT IN ('draft', 'completed', 'rejected') AND deleted_at IS NULL
       AND stage_changed_at IS NOT NULL AND DATEDIFF(CURDATE(), stage_changed_at) >= ?`,
      [minDaysInStage]
    );
  }

  // ── Review assignments ────────────────────────────────────────────────────

  findReviewsDueSoon() {
    return this.rows(
      `SELECT a.id, a.reviewer_id, a.due_date, a.proposal_id, rp.title AS proposal_title
       FROM review_assignments a
       JOIN research_proposals rp ON rp.id = a.proposal_id
      WHERE a.status = 'pending' AND rp.deleted_at IS NULL
        AND a.due_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 2 DAY)`
    );
  }

  findOverdueReviews() {
    return this.rows(
      `SELECT a.id, a.reviewer_id, a.due_date, a.proposal_id, rp.title AS proposal_title,
            DATEDIFF(CURDATE(), a.due_date) AS days_overdue
       FROM review_assignments a
       JOIN research_proposals rp ON rp.id = a.proposal_id
      WHERE a.status = 'pending' AND rp.deleted_at IS NULL
        AND a.due_date IS NOT NULL AND a.due_date < CURDATE()`
    );
  }
}

module.exports = new ReminderRepository();
