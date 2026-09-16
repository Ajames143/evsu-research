const { BaseRepository } = require('../data/BaseRepository');

/** Links between a proposal, its complete paper and its publications (migration 081). */
class ResearchLinkRepository extends BaseRepository {
  constructor() {
    super('research_proposals');
  }

  findResearch(id) {
    return this.row(
      `SELECT id, instructor_id, submission_type, parent_proposal_id, title, stage
         FROM research_proposals WHERE id = ? AND deleted_at IS NULL`,
      [id]
    );
  }

  /** The proposal a complete paper completes. */
  findParent(parentId) {
    return this.row(
      `SELECT id, title, stage, reference_code FROM research_proposals
        WHERE id = ? AND deleted_at IS NULL`,
      [parentId]
    );
  }

  /** Complete papers filed against a proposal. */
  findPapers(proposalId) {
    return this.rows(
      `SELECT id, title, stage, reference_code FROM research_proposals
        WHERE parent_proposal_id = ? AND deleted_at IS NULL ORDER BY id`,
      [proposalId]
    );
  }

  /** Publications linked to any of these research ids. */
  findPublications(researchIds) {
    if (!researchIds.length) return Promise.resolve([]);
    return this.rows(
      `SELECT id, proposal_id, title, publication_type, journal_name, publication_date, verification_status
         FROM publications
        WHERE deleted_at IS NULL AND proposal_id IN (${researchIds.map(() => '?').join(',')})
        ORDER BY publication_date DESC, id DESC`,
      researchIds
    );
  }

  /** The owner's proposals a complete paper could complete. */
  findParentOptions(instructorId, excludeId) {
    return this.rows(
      `SELECT id, title, stage, reference_code FROM research_proposals
        WHERE deleted_at IS NULL AND instructor_id = ? AND submission_type = 'proposal' AND id <> ?
        ORDER BY created_at DESC`,
      [instructorId, excludeId]
    );
  }

  /** The owner's publications not yet linked to any research. */
  findUnlinkedPublications(instructorId) {
    return this.rows(
      `SELECT id, title, publication_date FROM publications
        WHERE deleted_at IS NULL AND instructor_id = ? AND proposal_id IS NULL
        ORDER BY publication_date DESC, id DESC`,
      [instructorId]
    );
  }

  findPublication(id) {
    return this.row(
      'SELECT id, instructor_id, proposal_id, title FROM publications WHERE id = ? AND deleted_at IS NULL',
      [id]
    );
  }

  setParent(id, parentId) {
    return this.run('UPDATE research_proposals SET parent_proposal_id = ? WHERE id = ?', [parentId, id]);
  }

  setPublicationResearch(publicationId, researchId) {
    return this.run('UPDATE publications SET proposal_id = ? WHERE id = ?', [researchId, publicationId]);
  }
}

module.exports = new ResearchLinkRepository();
