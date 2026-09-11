const { BaseRepository } = require('../data/BaseRepository');

/**
 * Resolves a stored upload path back to the record that owns it.
 *
 * Everything under /uploads is served by UUID filename, so the only way to
 * decide who may read a file is to look up what it is attached to. These
 * queries are keyed on file_path rather than on an id, which is what makes
 * them their own concern rather than part of each entity's repository.
 *
 * They return the owning row, not a verdict — the permission rules stay in
 * the middleware.
 */
class FileAccessRepository extends BaseRepository {
  // No single owning table; every method names its own.
  constructor() {
    super(null);
  }

  /** The proposal a document belongs to, with the faculty member behind it. */
  findProposalDocumentOwner(storedPath) {
    return this.row(
      `SELECT pd.proposal_id, rp.instructor_id
       FROM proposal_documents pd
       JOIN research_proposals rp ON rp.id = pd.proposal_id
      WHERE pd.file_path = ?`,
      [storedPath]
    );
  }

  /** The conversation a chat attachment was posted in. */
  findAttachmentConversation(storedPath) {
    return this.row(
      `SELECT m.conversation_id
       FROM message_attachments ma
       JOIN messages m ON m.id = ma.message_id
      WHERE ma.file_path = ?`,
      [storedPath]
    );
  }

  /** A policy's publication status — what decides whether it is public. */
  findPolicyStatus(storedPath) {
    return this.row(
      'SELECT status FROM policies WHERE file_path = ? AND deleted_at IS NULL',
      [storedPath]
    );
  }

  /** The faculty member whose presentation paperwork this is. */
  findPresentationDocumentOwner(storedPath) {
    return this.row(
      `SELECT d.instructor_id
       FROM presentation_documents pd
       JOIN dissemination_records d ON d.id = pd.record_id
      WHERE pd.file_path = ? AND d.deleted_at IS NULL`,
      [storedPath]
    );
  }

  /**
   * The faculty member whose publication this PDF belongs to, along with the
   * linked co-authors — a co-author on the paper may read the paper.
   */
  findPublicationFileOwner(storedPath) {
    return this.row(
      `SELECT p.id, p.instructor_id,
              (SELECT GROUP_CONCAT(pca.faculty_id)
                 FROM publication_co_authors pca
                WHERE pca.publication_id = p.id) AS co_author_ids
       FROM publications p
      WHERE p.file_path = ? AND p.deleted_at IS NULL`,
      [storedPath]
    );
  }

  /** Truthy when this filename is some faculty member's current profile photo. */
  findPhotoOwner(storedFilename) {
    return this.row('SELECT user_id FROM faculty WHERE photo = ? LIMIT 1', [storedFilename]);
  }
}

module.exports = new FileAccessRepository();
