const { BaseRepository } = require('../data/BaseRepository');
const { PRESENTED_DRAFT_PROPOSAL, notHearingPresentation } = require('../domain/proposalFilters');

/** Links between a proposal, its complete paper and its publications (migration 081). */
class ResearchLinkRepository extends BaseRepository {
  constructor() {
    super('research_proposals');
  }

  findResearch(id) {
    return this.row(
      `SELECT id, instructor_id, submission_type, parent_proposal_id, title, stage, status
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
      `SELECT p.id, p.proposal_id, p.title, p.publication_type, p.journal_name, p.publication_date, p.verification_status
         FROM publications p JOIN research_proposals rp ON rp.id = p.proposal_id AND rp.instructor_id = p.instructor_id
        WHERE p.deleted_at IS NULL AND rp.deleted_at IS NULL AND p.proposal_id IN (${researchIds.map(() => '?').join(',')})
        ORDER BY p.publication_date DESC, p.id DESC`,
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

  // ── Research Lifecycle Profile reads (domain/lifecycle.js) ──────────────

  findLifecycleResearch(id) {
    return this.row(
      `SELECT id, instructor_id, submission_type, parent_proposal_id, title, reference_code, stage,
              progress_percent, DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date, DATE_FORMAT(end_date, '%Y-%m-%d') AS end_date,
              is_ongoing_study, is_published_study, updated_at,
              ${PRESENTED_DRAFT_PROPOSAL} AS is_presented_draft
         FROM research_proposals rp WHERE rp.id = ? AND rp.deleted_at IS NULL`,
      [id]
    );
  }

  findLifecyclePapers(proposalId) {
    return this.rows(
      `SELECT id, title, reference_code, stage, is_ongoing_study, is_published_study, updated_at FROM research_proposals
        WHERE parent_proposal_id = ? AND deleted_at IS NULL ORDER BY id`,
      [proposalId]
    );
  }

  /** The project's outputs across every one of its research ids. */
  async findLifecycleOutputs(ids) {
    const marks = ids.map(() => '?').join(',');
    const ownedResearch = `EXISTS (SELECT 1 FROM research_proposals rp
      WHERE rp.id = output.proposal_id AND rp.instructor_id = output.instructor_id AND rp.deleted_at IS NULL)`;
    const [conferences, publications, transfers, commercialization, policies, policyUtilizations] = await Promise.all([
      this.rows(
        `SELECT id, title, venue_or_outlet, conference_status, DATE_FORMAT(event_date, '%Y-%m-%d') AS event_date, verification_status, updated_at
           FROM dissemination_records output
          WHERE deleted_at IS NULL AND type = 'conference_presentation' AND proposal_id IN (${marks}) AND ${ownedResearch}
            AND ${notHearingPresentation('output')}
          ORDER BY event_date DESC, id DESC`, ids),
      this.rows(
        `SELECT id, title, journal_name, publication_year, publication_status, verification_status, updated_at
           FROM publications output WHERE deleted_at IS NULL AND proposal_id IN (${marks}) AND ${ownedResearch}
          ORDER BY publication_year DESC, id DESC`, ids),
      this.rows(
        `SELECT id, title, stage, status, ip_type, ip_status, ip_filing_date, ip_grant_date, verification_status, updated_at
           FROM tech_transfers output WHERE deleted_at IS NULL AND proposal_id IN (${marks}) AND ${ownedResearch}
          ORDER BY updated_at DESC, id DESC`, ids),
      this.rows(
        `SELECT id, product_name, stage, verification_status, updated_at
           FROM commercialization_records output WHERE deleted_at IS NULL AND proposal_id IN (${marks}) AND ${ownedResearch}
          ORDER BY updated_at DESC, id DESC`, ids),
      this.rows(
        `SELECT id, title, status, updated_at FROM policies
          WHERE deleted_at IS NULL AND source_proposal_id IN (${marks})
          ORDER BY updated_at DESC, id DESC`, ids),
      this.rows(
        `SELECT id, title, stage, verification_status, updated_at FROM research_policy_utilizations
          WHERE deleted_at IS NULL AND proposal_id IN (${marks})
          ORDER BY updated_at DESC, id DESC`, ids),
    ]);
    return { conferences, publications, transfers, commercialization, policies, policyUtilizations };
  }

  /** When the researcher last confirmed this project in an update cycle (migration 080). */
  lastConfirmed(ids) {
    return this.value(
      `SELECT MAX(s.submitted_at)
         FROM update_cycle_confirmations c
         JOIN update_cycle_submissions s ON s.cycle_id = c.cycle_id AND s.faculty_id = c.faculty_id
        WHERE c.record_type = 'proposal' AND c.record_id IN (${ids.map(() => '?').join(',')})`,
      ids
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
