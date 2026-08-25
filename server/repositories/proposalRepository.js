const { BaseRepository } = require('../data/BaseRepository');

/**
 * research_proposals — the system's central aggregate.
 *
 * Shared by the modules that hang off a proposal (budget, outcomes,
 * dissemination, ethics …) as well as the proposal workflow itself.
 */
class ProposalRepository extends BaseRepository {
  constructor() {
    super('research_proposals');
  }

  /** The proposal id, only if this researcher owns it and it is not deleted. */
  findOwned(proposalId, instructorId) {
    return this.row(
      'SELECT id FROM research_proposals WHERE id = ? AND instructor_id = ? AND deleted_at IS NULL',
      [proposalId, instructorId]
    );
  }

  findLive(proposalId, columns = '*') {
    return this.row(
      `SELECT ${columns} FROM research_proposals WHERE id = ? AND deleted_at IS NULL`,
      [proposalId]
    );
  }

  /** A proposal with the account behind it — the person to notify. */
  findWithProponentUser(proposalId) {
    return this.row(
      `SELECT rp.id, rp.title, rp.instructor_id, i.user_id, i.first_name, i.last_name
         FROM research_proposals rp
         JOIN faculty i ON rp.instructor_id = i.id
        WHERE rp.id = ? AND rp.deleted_at IS NULL`,
      [proposalId]
    );
  }
}

module.exports = new ProposalRepository();
