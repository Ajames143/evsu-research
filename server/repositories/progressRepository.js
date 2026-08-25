const { BaseRepository } = require('../data/BaseRepository');

/** Milestone updates logged against a proposal (progress_updates). */
class ProgressRepository extends BaseRepository {
  constructor() {
    super('progress_updates');
  }

  count(where, params) {
    return this.value(
      `SELECT COUNT(*) AS total
       FROM progress_updates pu
       JOIN research_proposals rp ON pu.proposal_id = rp.id
       JOIN faculty i ON rp.instructor_id = i.id
       ${where}`,
      params
    );
  }

  findPage(where, params, { perPage, offset }) {
    return this.rows(
      `SELECT pu.*, rp.title AS proposal_title, i.first_name, i.last_name
       FROM progress_updates pu
       JOIN research_proposals rp ON pu.proposal_id = rp.id
       JOIN faculty i ON rp.instructor_id = i.id
       ${where}
       ORDER BY pu.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );
  }

  /** The proposal id, only if this researcher owns it. */
  findOwnedProposal(proposalId, instructorId) {
    return this.row(
      'SELECT id FROM research_proposals WHERE id = ? AND instructor_id = ? AND deleted_at IS NULL',
      [proposalId, instructorId]
    );
  }

  insert({ proposalId, milestone, percentage, remarks }, conn) {
    return this.run(
      'INSERT INTO progress_updates(proposal_id,milestone,percentage,remarks,created_at) VALUES(?,?,?,?,NOW())',
      [proposalId, milestone, percentage, remarks],
      conn
    );
  }

  /**
   * Takes the highest reported figure rather than the most recent one: a
   * progress bar that jumps backwards because someone logged an earlier
   * milestone late reads as data loss to the researcher.
   */
  raiseProposalProgress(proposalId, percentage, conn) {
    return this.run(
      'UPDATE research_proposals SET progress_percent=GREATEST(COALESCE(progress_percent,0), ?), updated_at=NOW() WHERE id=?',
      [percentage, proposalId],
      conn
    );
  }
}

module.exports = new ProgressRepository();
