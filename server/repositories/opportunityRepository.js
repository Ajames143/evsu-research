const { BaseRepository } = require('../data/BaseRepository');
const { OPPORTUNITY_DIMENSIONS } = require('../domain/opportunity');

/** Research opportunity ratings (migration 083). */
class OpportunityRepository extends BaseRepository {
  constructor() {
    super('research_opportunity_ratings');
  }

  findResearch(proposalId) {
    return this.row(
      'SELECT id, instructor_id, title FROM research_proposals WHERE id = ? AND deleted_at IS NULL',
      [proposalId]
    );
  }

  findForProposal(proposalId) {
    return this.rows(
      `SELECT dimension, official_rating, official_note, rated_at, suggested_rating, suggested_note, suggested_at
         FROM research_opportunity_ratings WHERE proposal_id = ?`,
      [proposalId]
    );
  }

  setOfficial(proposalId, dimension, { rating, note, userId }, conn) {
    return this.run(
      `INSERT INTO research_opportunity_ratings (proposal_id, dimension, official_rating, official_note, rated_by, rated_at)
       VALUES (?, ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE official_rating = VALUES(official_rating), official_note = VALUES(official_note),
         rated_by = VALUES(rated_by), rated_at = NOW()`,
      [proposalId, dimension, rating, note, userId],
      conn
    );
  }

  setSuggested(proposalId, dimension, { rating, note, userId }) {
    return this.run(
      `INSERT INTO research_opportunity_ratings (proposal_id, dimension, suggested_rating, suggested_note, suggested_by, suggested_at)
       VALUES (?, ?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE suggested_rating = VALUES(suggested_rating), suggested_note = VALUES(suggested_note),
         suggested_by = VALUES(suggested_by), suggested_at = NOW()`,
      [proposalId, dimension, rating, note, userId]
    );
  }

  /** Keeps a legacy candidate flag (061) in step with the official rating. */
  setFlag(proposalId, dimension, value, conn) {
    const column = OPPORTUNITY_DIMENSIONS[dimension].flag;
    return this.run(`UPDATE research_proposals SET ${column} = ? WHERE id = ?`, [value, proposalId], conn);
  }

  /** Official ratings counted per pathway and strength, for reports. */
  summary(scope = { sql: '1 = 1', params: [] }) {
    return this.rows(
      `SELECT r.dimension, r.official_rating AS rating, COUNT(*) AS count
         FROM research_opportunity_ratings r
         JOIN research_proposals rp ON rp.id = r.proposal_id AND rp.deleted_at IS NULL
        WHERE r.official_rating IS NOT NULL AND ${scope.sql}
        GROUP BY r.dimension, r.official_rating`,
      scope.params
    );
  }

  /** Faculty suggestions that differ from (or have no) official rating. */
  pendingSuggestions(scope = { sql: '1 = 1', params: [] }) {
    return this.value(
      `SELECT COUNT(*) FROM research_opportunity_ratings r
         JOIN research_proposals rp ON rp.id = r.proposal_id AND rp.deleted_at IS NULL
        WHERE r.suggested_rating IS NOT NULL
          AND (r.official_rating IS NULL OR r.suggested_at > COALESCE(r.rated_at, '1970-01-01'))
          AND ${scope.sql}`,
      scope.params
    );
  }
}

module.exports = new OpportunityRepository();
