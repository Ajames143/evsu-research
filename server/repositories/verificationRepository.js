const { BaseRepository } = require('../data/BaseRepository');
const { VERIFIABLE_TYPES, VERIFICATION_STATUS } = require('../domain/verification');

/**
 * The verification queue: one row shape across every verifiable table.
 * Table and column names come from VERIFIABLE_TYPES, never from the request.
 */
function queueSelect(type) {
  const { table, titleColumn, dateColumn, linkIdColumn } = VERIFIABLE_TYPES[type];
  return `
    SELECT '${type}' AS record_type, r.id, r.${titleColumn} AS title,
           r.${dateColumn} AS record_date, r.instructor_id,
           ${linkIdColumn ? `r.${linkIdColumn}` : 'NULL'} AS link_id,
           r.verification_status, r.verification_remarks, r.verified_at,
           r.updated_at, f.first_name, f.last_name, d.name AS department,
           TRIM(CONCAT(COALESCE(vf.first_name, ''), ' ', COALESCE(vf.last_name, ''))) AS verified_by_name,
           vu.email AS verified_by_email
      FROM ${table} r
      JOIN faculty f ON f.id = r.instructor_id
      LEFT JOIN departments d ON d.id = f.department_id
      LEFT JOIN users vu ON vu.id = r.verified_by
      LEFT JOIN faculty vf ON vf.user_id = vu.id
     WHERE r.deleted_at IS NULL`;
}

class VerificationRepository extends BaseRepository {
  constructor() {
    super(null);
  }

  /** @param {{ types: string[], status: string|null, search: string|null }} filters */
  union({ types, status, search }) {
    const parts = [];
    const params = [];
    for (const type of types) {
      let sql = queueSelect(type);
      if (status) { sql += ' AND r.verification_status = ?'; params.push(status); }
      if (search) {
        sql += ` AND (r.${VERIFIABLE_TYPES[type].titleColumn} LIKE ? OR CONCAT(f.first_name, ' ', f.last_name) LIKE ?)`;
        params.push(`%${search}%`, `%${search}%`);
      }
      parts.push(sql);
    }
    return { sql: parts.join('\nUNION ALL\n'), params };
  }

  count(filters) {
    const { sql, params } = this.union(filters);
    return this.value(`SELECT COUNT(*) AS total FROM (${sql}) q`, params);
  }

  findPage(filters, { perPage, offset }) {
    const { sql, params } = this.union(filters);
    // Oldest first while waiting, so nothing sits at the bottom of the pile.
    return this.rows(
      `SELECT * FROM (${sql}) q ORDER BY q.updated_at ASC, q.id ASC LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );
  }

  /** Records per status across every verifiable table. */
  countsByStatus() {
    const sql = Object.values(VERIFIABLE_TYPES)
      .map(({ table }) => `SELECT verification_status FROM ${table} WHERE deleted_at IS NULL`)
      .join(' UNION ALL ');
    return this.rows(`SELECT verification_status AS status, COUNT(*) AS count FROM (${sql}) q GROUP BY verification_status`);
  }

  findRecord(type, id) {
    const { table, titleColumn } = VERIFIABLE_TYPES[type];
    return this.row(
      `SELECT r.id, r.instructor_id, r.${titleColumn} AS title, r.verification_status, f.user_id AS owner_user_id
         FROM ${table} r
         LEFT JOIN faculty f ON f.id = r.instructor_id
        WHERE r.id = ? AND r.deleted_at IS NULL`,
      [id]
    );
  }

  isPublicationCoAuthor(publicationId, facultyId) {
    return this.value(
      'SELECT COUNT(*) AS c FROM publication_co_authors WHERE publication_id = ? AND faculty_id = ?',
      [publicationId, facultyId]
    ).then(c => Number(c) > 0);
  }

  setDecision(type, id, { status, remarks, userId }) {
    const { table } = VERIFIABLE_TYPES[type];
    return this.run(
      `UPDATE ${table}
          SET verification_status = ?, verification_remarks = ?, verified_by = ?, verified_at = NOW()
        WHERE id = ?`,
      [status, remarks, userId, id]
    );
  }

  /**
   * Puts an edited record back in the queue. Remarks from a return stay, so the
   * verifier can see what was asked for when the correction comes back.
   */
  resubmit(type, id) {
    const { table } = VERIFIABLE_TYPES[type];
    return this.run(
      `UPDATE ${table}
          SET verification_status = ?, verified_by = NULL, verified_at = NULL
        WHERE id = ?`,
      [VERIFICATION_STATUS.FOR_VERIFICATION, id]
    );
  }
}

module.exports = new VerificationRepository();
