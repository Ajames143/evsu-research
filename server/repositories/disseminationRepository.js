const { BaseRepository } = require('../data/BaseRepository');

const FROM_RECORDS = `FROM dissemination_records d
  JOIN faculty i ON d.instructor_id = i.id
  LEFT JOIN research_proposals rp ON rp.id = d.proposal_id AND rp.instructor_id = d.instructor_id AND rp.deleted_at IS NULL`;

/** Dissemination records and the documents attached to a presentation. */
class DisseminationRepository extends BaseRepository {
  constructor() {
    super('dissemination_records');
  }

  count(where, params) {
    return this.value(`SELECT COUNT(*) AS total ${FROM_RECORDS} ${where}`, params);
  }

  findPage(where, params, { perPage, offset }) {
    return this.rows(
      `SELECT d.*, i.first_name, i.last_name, rp.title AS proposal_title
       ${FROM_RECORDS}
       ${where}
       ORDER BY d.event_date DESC, d.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );
  }

  /** The fields the write rule needs, for a live record or including deleted ones. */
  findForWrite(recordId, { includeDeleted = false } = {}) {
    return this.row(
      `SELECT id, instructor_id, type, title FROM dissemination_records
        WHERE id = ?${includeDeleted ? '' : ' AND deleted_at IS NULL'}`,
      [recordId]
    );
  }

  async create(values, conn) {
    const result = await this.run(
      `INSERT INTO dissemination_records
         (proposal_id, publication_id, instructor_id, type, presentation_type, conference_status, title, venue_or_outlet, organizer, event_date, url, description, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [
        values.proposalId, values.publicationId, values.instructorId, values.type,
        values.presentationType, values.conferenceStatus ?? null, values.title, values.venueOrOutlet, values.organizer,
        values.eventDate, values.url, values.description,
      ], conn
    );
    return result.insertId;
  }

  patch(recordId, { clause, params }) {
    return this.run(`UPDATE dissemination_records SET ${clause} WHERE id = ?`, [...params, recordId]);
  }

  softDelete(recordId) {
    return this.run(
      'UPDATE dissemination_records SET deleted_at = NOW(), updated_at = NOW() WHERE id = ?',
      [recordId]
    );
  }

  // ── Presentation documents ────────────────────────────────────────────────

  findDocumentsForRecords(recordIds) {
    return this.rows(
      `SELECT id, record_id, doc_type, file_name, file_path, file_size, file_type, created_at
         FROM presentation_documents
        WHERE record_id IN (?)`,
      [recordIds]
    );
  }

  findDocumentSlot(recordId, docType) {
    return this.row(
      'SELECT id, file_path FROM presentation_documents WHERE record_id = ? AND doc_type = ?',
      [recordId, docType]
    );
  }

  findDocument(docId, recordId) {
    return this.row(
      'SELECT id, doc_type, file_path FROM presentation_documents WHERE id = ? AND record_id = ?',
      [docId, recordId]
    );
  }

  deleteDocument(docId) {
    return this.run('DELETE FROM presentation_documents WHERE id = ?', [docId]);
  }

  async createDocument({ recordId, docType, fileName, filePath, fileSize, fileType, uploadedBy }) {
    const result = await this.run(
      `INSERT INTO presentation_documents
         (record_id, doc_type, file_name, file_path, file_size, file_type, uploaded_by)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [recordId, docType, fileName, filePath, fileSize, fileType, uploadedBy]
    );
    return result.insertId;
  }
}

module.exports = new DisseminationRepository();
