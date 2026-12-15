const { BaseRepository } = require('../data/BaseRepository');
const { VERIFIABLE_TYPES, VERIFICATION_STATUS } = require('../domain/verification');
const { buildPatch } = require('../core/sqlPatch');

/**
 * The verification queue: one row shape across every verifiable table.
 * Table and column names come from VERIFIABLE_TYPES, never from the request.
 */
function queueSelect(type) {
  const { table, titleColumn, dateColumn, linkIdColumn } = VERIFIABLE_TYPES[type];
  return `
    SELECT '${type}' AS record_type, r.id, r.${titleColumn} AS title,
           r.${dateColumn} AS record_date, ${type === 'publication' ? 'r.publication_year' : 'NULL'} AS record_year, r.instructor_id,
           ${linkIdColumn ? `r.${linkIdColumn}` : 'NULL'} AS link_id,
           r.verification_status, r.verification_remarks, r.verified_at,
           r.updated_at, f.first_name, f.last_name, d.name AS department,
           COALESCE(NULLIF(f.campus, ''), d.campus) AS campus,
           TRIM(CONCAT(COALESCE(vf.first_name, ''), ' ', COALESCE(vf.last_name, ''))) AS verified_by_name,
           vu.email AS verified_by_email
      FROM ${table} r
      JOIN faculty f ON f.id = r.instructor_id
      LEFT JOIN departments d ON d.id = f.department_id
      LEFT JOIN users vu ON vu.id = r.verified_by
      LEFT JOIN faculty vf ON vf.user_id = vu.id
     WHERE r.deleted_at IS NULL`;
}

const EVIDENCE_COLUMNS = {
  publication: ['publication_type', 'journal_name', 'index_type', 'url', 'file_name', 'file_path'],
  dissemination: ['type', 'venue_or_outlet', 'description', 'url'],
  tech_transfer: ['stage', 'description', 'ip_type', 'ip_registration_no', 'partner_name', 'agreement_ref', 'remarks'],
  commercialization: ['stage', 'description', 'market', 'partner_name', 'remarks'],
  policy_utilization: ['stage', 'stakeholder', 'description'],
};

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

  /**
   * Newest (most recently submitted or changed) first, so a new record leads
   * the table. Verify All passes oldestFirst so long waiters are cleared first.
   */
  findQueueRows(filters, pagination, { oldestFirst = false } = {}) {
    const { sql, params } = this.union(filters);
    const dir = oldestFirst ? 'ASC' : 'DESC';
    const ordered = `SELECT * FROM (${sql}) q ORDER BY q.updated_at ${dir}, q.id ${dir}, q.record_type ASC`;
    if (!pagination) return this.rows(ordered, params);
    return this.rows(`${ordered} LIMIT ? OFFSET ?`, [...params, pagination.perPage, pagination.offset]);
  }

  findImportFaculty() {
    return this.rows(`SELECT f.id, f.first_name, f.middle_name, f.last_name, f.orcid, f.department_id
      FROM faculty f JOIN users u ON u.id = f.user_id WHERE u.deleted_at IS NULL`);
  }

  async lockImportFaculty(ids, conn) {
    const rows = await this.rows('SELECT id FROM faculty WHERE id IN (?) ORDER BY id FOR UPDATE', [ids], conn);
    return new Set(rows.map(row => row.id));
  }

  findImportedRecord(type, body, year, conn) {
    const { table, titleColumn } = VERIFIABLE_TYPES[type];
    const identity = [`${titleColumn} = ?`];
    const identityParams = [body.title];
    if (type === 'tech_transfer' && body.ip_application_no) {
      identity.push('ip_application_no = ?');
      identityParams.push(body.ip_application_no);
    }
    if (type === 'publication' && /^https?:\/\/(?:dx\.)?doi\.org\/10\./i.test(body.url)) {
      identity.push('url = ?');
      identityParams.push(body.url);
    }
    const params = [body.instructor_id, ...identityParams];
    const conditions = ['instructor_id = ?', `(${identity.join(' OR ')})`, 'deleted_at IS NULL'];
    let exact = 'TRUE';
    let exactParams = [];
    if (type === 'publication') {
      conditions.push('publication_type = ?');
      params.push(body.publication_type);
      exact = 'publication_year <=> ?';
      exactParams = [year];
    }
    if (type === 'dissemination') {
      conditions.push('type = ?');
      params.push(body.type);
      exact = '(venue_or_outlet <=> ? AND event_date <=> ?)';
      exactParams = [body.venue_or_outlet, body.event_date];
    }
    return this.rows(`SELECT id, ${exact} AS exact_match FROM ${table} WHERE ${conditions.join(' AND ')} FOR UPDATE`, [...exactParams, ...params], conn);
  }

  importDepartments(conn) {
    return this.rows('SELECT id, name, college, campus FROM departments', [], conn);
  }

  importCampuses(conn) {
    return this.rows('SELECT name FROM campuses WHERE is_active = 1', [], conn);
  }

  patchImportFaculty(id, fields, conn) {
    return this.patchImportRow('faculty', id, fields, {}, conn);
  }

  patchImportedRecord(type, id, fields, coAuthorsChanged, conn) {
    return this.patchImportRow(VERIFIABLE_TYPES[type].table, id, fields, {
      verification_status: VERIFICATION_STATUS.FOR_VERIFICATION, verified_by: null, verified_at: null,
    }, conn, coAuthorsChanged);
  }

  async patchImportRow(table, id, fields, reset, conn, force = false) {
    const entries = Object.entries(fields).filter(([, value]) => value !== undefined);
    if (!entries.length && !force) return false;
    const patch = buildPatch({ ...fields, ...reset });
    const differences = force ? '' : ` AND NOT (${entries.map(([column]) => `BINARY ${column} <=> BINARY ?`).join(' AND ')})`;
    const values = force ? [] : entries.map(([, value]) => value);
    const result = await this.run(`UPDATE ${table} SET ${patch.clause} WHERE id = ?${differences}`, [...patch.params, id, ...values], conn);
    return result.affectedRows > 0;
  }

  /** Records per status across every verifiable table. */
  verifiedByLocation() {
    const { sql, params } = this.union({
      types: Object.keys(VERIFIABLE_TYPES), status: VERIFICATION_STATUS.VERIFIED,
    });
    return this.rows(`SELECT campus, department, COUNT(*) AS count FROM (${sql}) q GROUP BY campus, department`, params);
  }

  countsByStatus() {
    const sql = Object.values(VERIFIABLE_TYPES)
      .map(({ table }) => `SELECT verification_status FROM ${table} WHERE deleted_at IS NULL`)
      .join(' UNION ALL ');
    return this.rows(`SELECT verification_status AS status, COUNT(*) AS count FROM (${sql}) q GROUP BY verification_status`);
  }

  findProjectOutputs(proposalId) {
    const types = Object.keys(VERIFIABLE_TYPES);
    const sql = types.map(type => {
      const { table, titleColumn } = VERIFIABLE_TYPES[type];
      return `SELECT '${type}' AS record_type, id, ${titleColumn} AS title, verification_status
                FROM ${table} WHERE proposal_id = ? AND deleted_at IS NULL`;
    }).join(' UNION ALL ');
    return this.rows(sql + ' ORDER BY record_type, title, id', types.map(() => proposalId));
  }

  findEvidence(type, id) {
    const { table, titleColumn, dateColumn } = VERIFIABLE_TYPES[type];
    const columns = EVIDENCE_COLUMNS[type].map(column => 'r.' + column).join(', ');
    return this.row(
      `SELECT r.${titleColumn} AS title, r.${dateColumn} AS record_date,
              r.proposal_id, r.verification_status, r.verification_remarks,
              CONCAT(f.first_name, ' ', f.last_name) AS faculty, ${columns}
         FROM ${table} r JOIN faculty f ON f.id = r.instructor_id
        WHERE r.id = ? AND r.deleted_at IS NULL`,
      [id],
    );
  }

  findRecord(type, id) {
    const { table, titleColumn } = VERIFIABLE_TYPES[type];
    return this.row(
      `SELECT r.id, r.instructor_id, r.${titleColumn} AS title, r.verification_status, r.updated_at, f.user_id AS owner_user_id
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

  setDecision(type, id, { status, remarks, userId, previousStatus, updatedAt }) {
    const { table } = VERIFIABLE_TYPES[type];
    return this.run(
      `UPDATE ${table}
          SET verification_status = ?, verification_remarks = ?, verified_by = ?, verified_at = NOW()
        WHERE id = ? AND deleted_at IS NULL
          AND verification_status = ? AND updated_at <=> ?`,
      [status, remarks, userId, id, previousStatus, updatedAt]
    );
  }

  /**
   * Takes a verified record back to the waiting queue, clearing who verified it
   * and the verifier's note. Matches only the still-verified, unchanged row.
   */
  unverify(type, id, { updatedAt }) {
    const { table } = VERIFIABLE_TYPES[type];
    return this.run(
      `UPDATE ${table}
          SET verification_status = ?, verification_remarks = NULL, verified_by = NULL, verified_at = NULL
        WHERE id = ? AND deleted_at IS NULL
          AND verification_status = ? AND updated_at <=> ?`,
      [VERIFICATION_STATUS.FOR_VERIFICATION, id, VERIFICATION_STATUS.VERIFIED, updatedAt]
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
