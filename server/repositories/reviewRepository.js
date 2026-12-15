const { BaseRepository } = require('../data/BaseRepository');

/** Review assignments, score sheets and panel decisions. */
class ReviewRepository extends BaseRepository {
  constructor() {
    super('reviews');
  }

  /** The proposal, with the fields every review use case needs. */
  findProposal(proposalId, conn) {
    return this.row(
      `SELECT rp.id, rp.title, rp.submission_type, rp.stage, rp.instructor_id,
              rp.cycle_year, rp.quarter,
              COALESCE(
                rp.research_cluster,
                (SELECT fo.label FROM proposal_form_options pfo
                   JOIN form_options fo ON fo.id = pfo.option_id
                  WHERE pfo.proposal_id = rp.id AND pfo.list_key = 'cluster' LIMIT 1)
              ) AS research_cluster,
              f.user_id AS owner_user_id,
              CONCAT(f.first_name, ' ', f.last_name) AS owner_name,
              d.name AS department
         FROM research_proposals rp
         JOIN faculty f ON f.id = rp.instructor_id
         LEFT JOIN departments d ON d.id = f.department_id
        WHERE rp.id = ? AND rp.deleted_at IS NULL`,
      [proposalId],
      conn
    );
  }

  /** Raw review_* rows from system_settings; defaults are applied above. */
  findSettings(conn) {
    return this.rows(
      "SELECT setting_key, setting_value FROM system_settings WHERE setting_key LIKE 'review\\_%'",
      undefined,
      conn
    );
  }

  /** The highest round already recorded for a proposal at one stage. */
  findMaxRound(proposalId, stage, conn) {
    return this.row(
      'SELECT MAX(round) AS r FROM review_assignments WHERE proposal_id = ? AND stage = ?',
      [proposalId, stage],
      conn
    );
  }

  /** The seated panel for one proposal/stage/round, with each score sheet. */
  findPanelMembers(proposalId, stage, round, conn) {
    return this.rows(
      `SELECT a.id, a.reviewer_id, a.status, a.due_date, a.coi_declared, a.submitted_at,
            COALESCE(NULLIF(TRIM(CONCAT(COALESCE(f.first_name, erp.first_name, ''),' ',COALESCE(f.last_name, erp.last_name, ''))),''), u.email) AS reviewer_name,
            u.email AS reviewer_email,
            r.id AS review_id, r.total_score, r.recommendation
       FROM review_assignments a
       JOIN users u ON u.id = a.reviewer_id
       LEFT JOIN faculty f ON f.user_id = u.id
       LEFT JOIN external_reviewer_profiles erp ON erp.user_id = u.id
       LEFT JOIN reviews r ON r.assignment_id = a.id
      WHERE a.proposal_id = ? AND a.stage = ? AND a.round = ?
      ORDER BY reviewer_name`,
      [proposalId, stage, round],
      conn
    );
  }

  /** The proponent behind a proposal — the hard conflict at assignment time. */
  findProposalOwnerForConflict(proposalId, conn) {
    return this.row(
      `SELECT rp.instructor_id, f.user_id AS owner_user_id, f.department_id,
              COALESCE(
                rp.research_cluster,
                (SELECT fo.label FROM proposal_form_options pfo
                   JOIN form_options fo ON fo.id = pfo.option_id
                  WHERE pfo.proposal_id = rp.id AND pfo.list_key = 'cluster' LIMIT 1)
              ) AS research_cluster
       FROM research_proposals rp
       JOIN faculty f ON f.id = rp.instructor_id
      WHERE rp.id = ? AND rp.deleted_at IS NULL`,
      [proposalId],
      conn
    );
  }

  /**
   * Every reviewer's panel memberships (075), with the cluster's label.
   *
   * Loaded for the whole pool in one go rather than per candidate — the pool
   * is only office roles plus mentor faculty, so this is a small table.
   */
  findPanelMemberships(conn) {
    return this.rows(
      `SELECT pm.user_id, pm.track, fo.label AS cluster
         FROM panel_members pm
         JOIN form_options fo ON fo.id = pm.cluster_option_id`,
      undefined,
      conn
    );
  }

  /** Everyone who may sit on a panel: office roles, plus mentor faculty. */
  findAssignableReviewers(conn) {
    return this.rows(
      `SELECT u.id, u.email, u.role,
            COALESCE(NULLIF(TRIM(CONCAT(COALESCE(f.first_name, erp.first_name, ''),' ',COALESCE(f.last_name, erp.last_name, ''))),''), u.email) AS name,
            f.id AS faculty_id, f.is_mentor, f.department_id, f.photo,
            d.name AS department
       FROM users u
       LEFT JOIN faculty f ON f.user_id = u.id
       LEFT JOIN external_reviewer_profiles erp ON erp.user_id = u.id
       LEFT JOIN departments d ON d.id = f.department_id
      WHERE u.is_active = 1 AND u.deleted_at IS NULL
        AND (u.role IN ('admin', 'coordinator', 'director', 'external_reviewer') OR f.is_mentor = 1)
      ORDER BY name`,
      undefined,
      conn
    );
  }

  /** Accounts of everyone listed as an author — also a hard conflict. */
  findAuthorUserIds(proposalId, conn) {
    return this.rows(
      `SELECT f.user_id
       FROM submission_authors sa
       JOIN faculty f ON f.id = sa.instructor_id
      WHERE sa.proposal_id = ? AND f.user_id IS NOT NULL`,
      [proposalId],
      conn
    );
  }

  /**
   * The chair's queue. The panel columns are aggregated per proposal for its
   * *current* round, so the queue can show "2/3 reviews in" without a query
   * per row.
   */
  /** `scope` is utils/scope orgScopeSql for rp.instructor_id (migration 085). */
  countQueue(stageWhere, scope = { sql: '1 = 1', params: [] }) {
    return this.value(
      `SELECT COUNT(*) AS total FROM research_proposals rp
        WHERE ${stageWhere} AND rp.deleted_at IS NULL AND ${scope.sql}`,
      scope.params
    );
  }

  findQueue(stageWhere, { perPage, offset }, scope = { sql: '1 = 1', params: [] }) {
    return this.rows(
      `SELECT rp.*, i.first_name, i.last_name, d.name AS department,
              (SELECT COUNT(*) FROM review_assignments a
                WHERE a.proposal_id = rp.id AND a.stage = rp.stage
                  AND a.round = (SELECT COALESCE(MAX(a2.round),1) FROM review_assignments a2
                                  WHERE a2.proposal_id = rp.id AND a2.stage = rp.stage)
                  AND a.status <> 'declined') AS panel_assigned,
              (SELECT COUNT(*) FROM review_assignments a
                WHERE a.proposal_id = rp.id AND a.stage = rp.stage
                  AND a.round = (SELECT COALESCE(MAX(a2.round),1) FROM review_assignments a2
                                  WHERE a2.proposal_id = rp.id AND a2.stage = rp.stage)
                  AND a.status = 'submitted') AS panel_submitted
       FROM research_proposals rp
       JOIN faculty i ON rp.instructor_id = i.id
       JOIN departments d ON i.department_id  = d.id
       WHERE ${stageWhere} AND rp.deleted_at IS NULL AND ${scope.sql}
       ORDER BY rp.submitted_at IS NULL, rp.submitted_at ASC, rp.created_at ASC
       LIMIT ? OFFSET ?`,
      [...scope.params, perPage, offset]
    );
  }

  queueCounts(scope = { sql: '1 = 1', params: [] }) {
    return this.row(
      `SELECT
         SUM(rp.stage IN ('submitted','research_hearing','in_house_review', 'review_completed', 'deferred')
             OR (rp.stage = 'draft' AND rp.submission_type = 'complete_paper'))   AS all_count,
         SUM(rp.stage = 'submitted')                                        AS submitted_count,
         SUM(rp.stage IN ('research_hearing', 'in_house_review', 'review_completed', 'deferred'))             AS under_review_count,
         SUM(rp.stage IN ('research_hearing', 'in_house_review', 'review_completed', 'deferred')
             AND COALESCE(rp.submission_type, 'proposal') = 'proposal')                                  AS hearing_count,
         SUM(rp.stage IN ('research_hearing', 'in_house_review', 'review_completed', 'deferred')
             AND COALESCE(rp.submission_type, 'proposal') <> 'proposal')                                 AS in_house_count,
         SUM(rp.stage = 'draft' AND rp.submission_type = 'complete_paper')                          AS saved_count
       FROM research_proposals rp
      WHERE rp.deleted_at IS NULL AND ${scope.sql}`,
      scope.params
    );
  }

  // ── Assignments ───────────────────────────────────────────────────────────

  findRoundReviewerIds(proposalId, stage, round) {
    return this.rows(
      'SELECT reviewer_id FROM review_assignments WHERE proposal_id = ? AND stage = ? AND round = ?',
      [proposalId, stage, round]
    );
  }

  /**
   * INSERT IGNORE against uq_assignment: re-seating a panel that already holds
   * someone is a no-op for them rather than a failed request.
   */
  seatReviewer({ proposalId, reviewerId, stage, round, dueDate, assignedBy }, conn) {
    return this.run(
      `INSERT IGNORE INTO review_assignments
         (proposal_id, reviewer_id, stage, round, due_date, assigned_by)
       VALUES (?,?,?,?,?,?)`,
      [proposalId, reviewerId, stage, round, dueDate, assignedBy],
      conn
    );
  }

  findAssignmentStatus(assignmentId) {
    return this.row('SELECT id, status, proposal_id FROM review_assignments WHERE id = ?', [assignmentId]);
  }

  findAssignment(assignmentId) {
    return this.row('SELECT * FROM review_assignments WHERE id = ?', [assignmentId]);
  }

  /**
   * Delete an assignment only when it has not been submitted.
   * Returns the raw db result; callers should check `.changes` — zero means
   * a score sheet landed between the status-check and this delete (race).
   */
  removeAssignment(assignmentId) {
    return this.run(
      "DELETE FROM review_assignments WHERE id = ? AND status <> 'submitted'",
      [assignmentId],
    );
  }

  findOwnAssignment(proposalId, reviewerId) {
    return this.row(
      'SELECT id FROM review_assignments WHERE proposal_id = ? AND reviewer_id = ? LIMIT 1',
      [proposalId, reviewerId]
    );
  }

  /** Whether the user sits on any panel for this proposal and has not declined. */
  findActiveAssignment(proposalId, reviewerId) {
    return this.row(
      "SELECT id FROM review_assignments WHERE proposal_id = ? AND reviewer_id = ? AND status <> 'declined' LIMIT 1",
      [proposalId, reviewerId]
    );
  }

  countMyAssignments(conds, params) {
    return this.value(
      `SELECT COUNT(*) AS total
         FROM review_assignments a
         JOIN research_proposals rp ON rp.id = a.proposal_id
        WHERE ${conds.join(' AND ')}`,
      params
    );
  }

  findMyAssignments(conds, params, { perPage, offset }) {
    return this.rows(
      `SELECT a.id, a.proposal_id, a.stage, a.round, a.status, a.due_date, a.submitted_at,
              rp.title, rp.submission_type, rp.cycle_year, rp.quarter, rp.stage AS proposal_stage,
              DATEDIFF(CURDATE(), a.due_date) AS days_past_due,
              r.total_score, r.recommendation
         FROM review_assignments a
         JOIN research_proposals rp ON rp.id = a.proposal_id
         LEFT JOIN reviews r ON r.assignment_id = a.id
        WHERE ${conds.join(' AND ')}
        ORDER BY a.status = 'submitted', a.due_date IS NULL, a.due_date ASC, a.assigned_at DESC
        LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );
  }

  findAssignmentWithProposal(assignmentId) {
    return this.row(
      `SELECT a.*, rp.title, rp.submission_type
         FROM review_assignments a
         JOIN research_proposals rp ON rp.id = a.proposal_id
        WHERE a.id = ?`,
      [assignmentId]
    );
  }

  /** Locks the assignment so two submissions of the same sheet cannot race. */
  lockAssignmentWithProposal(assignmentId, conn) {
    return this.row(
      `SELECT a.*, rp.submission_type
         FROM review_assignments a
         JOIN research_proposals rp ON rp.id = a.proposal_id
        WHERE a.id = ? FOR UPDATE`,
      [assignmentId],
      conn
    );
  }

  decline(assignmentId, remarks) {
    return this.run(
      "UPDATE review_assignments SET status = 'declined', coi_declared = 1, coi_remarks = ? WHERE id = ?",
      [remarks, assignmentId]
    );
  }

  markSubmitted(assignmentId, conn) {
    return this.run(
      "UPDATE review_assignments SET status = 'submitted', submitted_at = NOW() WHERE id = ?",
      [assignmentId],
      conn
    );
  }

  async countSubmittedInRound(proposalId, stage, round, conn) {
    const row = await this.row(
      "SELECT COUNT(*) AS n FROM review_assignments WHERE proposal_id = ? AND stage = ? AND round = ? AND status = 'submitted'",
      [proposalId, stage, round],
      conn
    );
    return Number(row.n);
  }

  // ── Score sheets ──────────────────────────────────────────────────────────

  findProposalDocuments(proposalId) {
    return this.rows(
      `SELECT id, doc_type, file_name, file_path
         FROM proposal_documents
        WHERE proposal_id = ? AND doc_type IN ('proposal', 'complete_paper')
        ORDER BY created_at DESC`,
      [proposalId]
    );
  }

  findScoresForAssignment(assignmentId) {
    return this.rows(
      `SELECT s.criterion_id, s.score, s.remarks
         FROM review_scores s
         JOIN reviews r ON r.id = s.review_id
        WHERE r.assignment_id = ?`,
      [assignmentId]
    );
  }

  /**
   * A scored review is not a decision: is_panel_decision = 0, and the
   * `decision` column carries the reviewer's recommendation only.
   */
  async createScoredReview(values, conn) {
    const result = await this.run(
      `INSERT INTO reviews
         (proposal_id, reviewer_id, assignment_id, rubric_id, decision, stage, comments,
          total_score, recommendation, round, is_panel_decision, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,0,NOW())`,
      [values.proposalId, values.reviewerId, values.assignmentId, values.rubricId,
       values.recommendation, values.stage, values.comments,
       values.total, values.recommendation, values.round],
      conn
    );
    return result.insertId;
  }

  insertScore({ reviewId, criterionId, score, remarks }, conn) {
    return this.run(
      'INSERT INTO review_scores (review_id, criterion_id, score, remarks) VALUES (?,?,?,?)',
      [reviewId, criterionId, score, remarks],
      conn
    );
  }

  // ── Panel decision ────────────────────────────────────────────────────────

  findProposalForDecision(proposalId, conn) {
    return this.row(
      `SELECT rp.title, rp.submission_type, rp.stage, rp.instructor_id, i.user_id FROM research_proposals rp
         JOIN faculty i ON rp.instructor_id=i.id WHERE rp.id=? AND rp.deleted_at IS NULL FOR UPDATE`,
      [proposalId],
      conn
    );
  }

  createPanelDecision({ proposalId, reviewerId, decision, stage, comments }, conn) {
    return this.run(
      `INSERT INTO reviews (proposal_id, reviewer_id, decision, stage, comments, is_panel_decision, created_at)
       VALUES (?,?,?,?,?,1,NOW())`,
      [proposalId, reviewerId, decision, stage, comments],
      conn
    );
  }

  // ── Starting the review track ─────────────────────────────────────────────

  findProposalStage(proposalId) {
    return this.row(
      'SELECT submission_type, stage, instructor_id FROM research_proposals WHERE id=? AND deleted_at IS NULL',
      [proposalId]
    );
  }

  startReview(proposalId, targetStage) {
    return this.run(
      "UPDATE research_proposals SET status='under_review', stage=?, stage_changed_at=NOW(), updated_at=NOW() WHERE id=? AND deleted_at IS NULL",
      [targetStage, proposalId]
    );
  }
}

module.exports = new ReviewRepository();
