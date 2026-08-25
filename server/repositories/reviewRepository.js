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

  /**
   * The chair's queue. The panel columns are aggregated per proposal for its
   * *current* round, so the queue can show "2/3 reviews in" without a query
   * per row.
   */
  findQueue(stageWhere) {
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
       WHERE ${stageWhere} AND rp.deleted_at IS NULL
       ORDER BY rp.submitted_at ASC`
    );
  }

  queueCounts() {
    return this.row(
      `SELECT
         SUM(stage IN ('submitted','research_hearing','in_house_review')) AS all_count,
         SUM(stage = 'submitted')                                        AS submitted_count,
         SUM(stage IN ('research_hearing','in_house_review'))             AS under_review_count
       FROM research_proposals WHERE deleted_at IS NULL`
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

  removeAssignment(assignmentId) {
    return this.run('DELETE FROM review_assignments WHERE id = ?', [assignmentId]);
  }

  findOwnAssignment(proposalId, reviewerId) {
    return this.row(
      'SELECT id FROM review_assignments WHERE proposal_id = ? AND reviewer_id = ? LIMIT 1',
      [proposalId, reviewerId]
    );
  }

  findMyAssignments(conds, params) {
    return this.rows(
      `SELECT a.id, a.proposal_id, a.stage, a.round, a.status, a.due_date, a.submitted_at,
              rp.title, rp.submission_type,
              DATEDIFF(CURDATE(), a.due_date) AS days_past_due,
              r.total_score, r.recommendation
         FROM review_assignments a
         JOIN research_proposals rp ON rp.id = a.proposal_id
         LEFT JOIN reviews r ON r.assignment_id = a.id
        WHERE ${conds.join(' AND ')}
        ORDER BY a.status = 'submitted', a.due_date IS NULL, a.due_date ASC, a.assigned_at DESC`,
      params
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
      'SELECT id, doc_type, file_name, file_path FROM proposal_documents WHERE proposal_id = ?',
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
      `SELECT rp.title, rp.submission_type, rp.stage, i.user_id FROM research_proposals rp
         JOIN faculty i ON rp.instructor_id=i.id WHERE rp.id=? AND rp.deleted_at IS NULL`,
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

  applyDecision(proposalId, { status, stage, approvedAt }, conn) {
    return this.run(
      `UPDATE research_proposals SET status=?, stage=?, stage_changed_at=NOW(),
       approved_at=COALESCE(?,approved_at), updated_at=NOW() WHERE id=?`,
      [status, stage, approvedAt, proposalId],
      conn
    );
  }

  // ── Starting the review track ─────────────────────────────────────────────

  findProposalStage(proposalId) {
    return this.row(
      'SELECT submission_type, stage FROM research_proposals WHERE id=? AND deleted_at IS NULL',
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
