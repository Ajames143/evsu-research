const { BaseRepository } = require('../data/BaseRepository');

/** Ethics protocols and their decisions (proposal_ethics_reviews). */
class EthicsRepository extends BaseRepository {
  constructor() {
    super('proposal_ethics_reviews');
  }

  countQueue(where, params) {
    return this.value(
      `SELECT COUNT(*) AS total
       FROM research_proposals rp
       LEFT JOIN proposal_ethics_reviews per ON per.proposal_id = rp.id
       ${where}`,
      params
    );
  }

  findQueuePage(where, params, { perPage, offset }) {
    return this.rows(
      `SELECT rp.id AS proposal_id, rp.title, i.first_name, i.last_name,
              COALESCE(per.status, 'not_submitted') AS status,
              per.protocol_number, per.submission_date, per.decision_date, per.remarks
       FROM research_proposals rp
       JOIN faculty i ON rp.instructor_id = i.id
       LEFT JOIN proposal_ethics_reviews per ON per.proposal_id = rp.id
       ${where}
       ORDER BY per.submission_date IS NULL, per.submission_date ASC
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );
  }

  findByProposal(proposalId) {
    return this.row('SELECT * FROM proposal_ethics_reviews WHERE proposal_id = ?', [proposalId]);
  }

  existsForProposal(proposalId) {
    return this.row('SELECT id FROM proposal_ethics_reviews WHERE proposal_id = ?', [proposalId]);
  }

  findProposalOwner(proposalId) {
    return this.row(
      'SELECT instructor_id FROM research_proposals WHERE id = ? AND deleted_at IS NULL',
      [proposalId]
    );
  }

  findProposalWithProponent(proposalId) {
    return this.row(
      `SELECT rp.title, rp.instructor_id, i.first_name, i.last_name
       FROM research_proposals rp JOIN faculty i ON rp.instructor_id = i.id
       WHERE rp.id = ? AND rp.deleted_at IS NULL`,
      [proposalId]
    );
  }

  /** Submit or resubmit: one row per proposal, reset to pending each time. */
  upsertSubmission(proposalId, protocolNumber) {
    return this.run(
      `INSERT INTO proposal_ethics_reviews (proposal_id, protocol_number, submission_date, status, created_at, updated_at)
       VALUES (?, ?, CURDATE(), 'pending', NOW(), NOW())
       ON DUPLICATE KEY UPDATE
         protocol_number = VALUES(protocol_number), submission_date = VALUES(submission_date),
         status = 'pending', decision_date = NULL, reviewer_id = NULL, updated_at = NOW()`,
      [proposalId, protocolNumber]
    );
  }

  /** The submitted protocol plus the account to notify of a decision. */
  findDecisionTarget(proposalId) {
    return this.row(
      `SELECT rp.title, i.user_id
       FROM proposal_ethics_reviews per
       JOIN research_proposals rp ON per.proposal_id = rp.id
       JOIN faculty i ON rp.instructor_id = i.id
       WHERE per.proposal_id = ?`,
      [proposalId]
    );
  }

  /** Read the current status so the service can guard against re-deciding. */
  findStatus(proposalId, conn) {
    return this.value(
      'SELECT status FROM proposal_ethics_reviews WHERE proposal_id = ?',
      [proposalId],
      conn
    );
  }

  /**
   * Overwrite the live status row AND append a history row.
   * Must be called inside a withTransaction block so both writes are atomic.
   */
  async recordDecisionWithHistory(proposalId, { status, remarks, reviewerId }, conn) {
    await this.run(
      'UPDATE proposal_ethics_reviews SET status = ?, remarks = ?, reviewer_id = ?, decision_date = CURDATE(), updated_at = NOW() WHERE proposal_id = ?',
      [status, remarks, reviewerId, proposalId],
      conn
    );
    await this.run(
      'INSERT INTO proposal_ethics_decision_history (proposal_id, reviewer_id, status, remarks, decided_at) VALUES (?, ?, ?, ?, NOW())',
      [proposalId, reviewerId, status, remarks],
      conn
    );
  }

  /** Accounts that should hear about a newly submitted protocol. */
  findReviewerUserIds() {
    return this.rows(
      "SELECT id FROM users WHERE role IN ('admin','coordinator','director') AND is_active = 1 AND deleted_at IS NULL"
    );
  }
}

module.exports = new EthicsRepository();
