const { BaseRepository } = require('../data/BaseRepository');

/* Linked co-authors, joined onto every row that goes out to the client. */
const CO_AUTHOR_SELECT = `
  (SELECT GROUP_CONCAT(CONCAT(cf.first_name, ' ', cf.last_name)
                       ORDER BY cf.last_name, cf.first_name SEPARATOR ', ')
     FROM publication_co_authors pca JOIN faculty cf ON cf.id = pca.faculty_id
    WHERE pca.publication_id = p.id) AS co_author_names,
  (SELECT GROUP_CONCAT(pca.faculty_id ORDER BY cf.last_name, cf.first_name)
     FROM publication_co_authors pca JOIN faculty cf ON cf.id = pca.faculty_id
    WHERE pca.publication_id = p.id) AS co_author_ids`;

/** Publications and their linked co-authors. */
class PublicationRepository extends BaseRepository {
  constructor() {
    super('publications');
  }

  count(where, params) {
    return this.value(`SELECT COUNT(*) AS total FROM publications p ${where}`, params);
  }

  findPage(where, params, { perPage, offset }) {
    return this.rows(
      `SELECT p.*, i.first_name, i.last_name, d.name AS department, rp.title AS proposal_title,
              ${CO_AUTHOR_SELECT}
       FROM publications p
       JOIN faculty i ON p.instructor_id = i.id
       LEFT JOIN departments d ON i.department_id = d.id
       LEFT JOIN research_proposals rp ON rp.id = p.proposal_id AND rp.instructor_id = p.instructor_id AND rp.deleted_at IS NULL
       ${where}
       ORDER BY p.publication_year DESC, p.created_at DESC, p.id DESC
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );
  }

  findLiveOwner(pubId) {
    return this.row('SELECT instructor_id FROM publications WHERE id = ? AND deleted_at IS NULL', [pubId]);
  }

  findOwner(pubId) {
    return this.row('SELECT instructor_id FROM publications WHERE id = ?', [pubId]);
  }

  /**
   * One publication with its linked co-author ids attached. `co_author_ids` is a
   * computed column, so the inherited findById — a plain SELECT * — does not
   * carry it; anything that authorises against the co-author list needs this.
   */
  findByIdWithCoAuthors(pubId) {
    return this.row(
      `SELECT p.*, ${CO_AUTHOR_SELECT} FROM publications p WHERE p.id = ?`,
      [pubId]
    );
  }

  async create({ instructorId, coAuthors, title, publicationType, typeFields, indexTypes, status,
                 publicationStatus = 'published', utilization, publicationYear, publicationDate, url, proposalId = null }, conn) {
    const result = await this.run(
      `INSERT INTO publications
         (instructor_id, co_authors, title, publication_type, journal_name, volume_no, issue_no,
          publisher, isbn, conference_name, conference_date, conference_location,
          index_type, status, publication_status, utilization, publication_year, publication_date, url, proposal_id,
          created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [instructorId, coAuthors, title, publicationType,
       typeFields.journal_name, typeFields.volume_no, typeFields.issue_no,
       typeFields.publisher, typeFields.isbn,
       typeFields.conference_name, typeFields.conference_date, typeFields.conference_location,
       indexTypes, status, publicationStatus, utilization, publicationYear, publicationDate, url, proposalId], conn
    );
    return result.insertId;
  }

  /** The stored PDF of a publication, or nulls when it carries none. */
  findFile(pubId) {
    return this.row(
      'SELECT file_name, file_path, file_size FROM publications WHERE id = ? AND deleted_at IS NULL',
      [pubId]
    );
  }

  /** Files the uploaded PDF against a publication, replacing any it already had. */
  setFile(pubId, { fileName, filePath, fileSize }) {
    return this.run(
      `UPDATE publications
          SET file_name = ?, file_path = ?, file_size = ?,
              uploaded_at = ?, updated_at = NOW()
        WHERE id = ?`,
      [fileName, filePath, fileSize, filePath ? new Date() : null, pubId]
    );
  }

  patch(pubId, { clause, params }) {
    return this.run(`UPDATE publications SET ${clause} WHERE id = ?`, [...params, pubId]);
  }

  softDelete(pubId) {
    return this.run('UPDATE publications SET deleted_at = NOW(), updated_at = NOW() WHERE id = ?', [pubId]);
  }

  /** Reject ids that name no faculty rather than surfacing an FK error as a 500. */
  async allFacultyExist(ids) {
    if (!ids.length) return true;
    const rows = await this.rows(
      `SELECT id FROM faculty WHERE id IN (${ids.map(() => '?').join(',')})`, ids
    );
    return rows.length === ids.length;
  }

  async findCoAuthorIds(pubId, conn) {
    const rows = await this.rows('SELECT faculty_id FROM publication_co_authors WHERE publication_id = ? ORDER BY faculty_id FOR UPDATE', [pubId], conn);
    return rows.map(row => row.faculty_id);
  }

  /** Replace a publication's linked co-authors with exactly `ids`. */
  async setCoAuthors(pubId, ids, conn) {
    await this.run('DELETE FROM publication_co_authors WHERE publication_id = ?', [pubId], conn);
    if (!ids.length) return;
    await this.run(
      `INSERT INTO publication_co_authors (publication_id, faculty_id)
       VALUES ${ids.map(() => '(?, ?)').join(', ')}`,
      ids.flatMap(id => [pubId, id]), conn
    );
  }
}

module.exports = new PublicationRepository();
module.exports.CO_AUTHOR_SELECT = CO_AUTHOR_SELECT;
