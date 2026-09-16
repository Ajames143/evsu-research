const { BaseRepository } = require('../data/BaseRepository');

const COLUMNS = `ce.id, ce.faculty_id, CONCAT(f.first_name, ' ', f.last_name) AS faculty_name, f.academic_rank,
  DATE_FORMAT(ce.starts_on, '%Y-%m-%d') AS starts_on, DATE_FORMAT(ce.ends_on, '%Y-%m-%d') AS ends_on,
  ce.reason, ce.min_proposals, ce.min_publications, ce.min_completed_papers,
  ce.created_at, ce.revoked_at, u.email AS created_by_email`;

const FROM = `FROM compliance_exemptions ce
  JOIN faculty f ON f.id = ce.faculty_id
  LEFT JOIN users u ON u.id = ce.created_by`;

/** Authorized compliance exemptions and adjusted requirements (migration 086). */
class ComplianceExemptionRepository extends BaseRepository {
  constructor() {
    super('compliance_exemptions');
  }

  findAll({ includeRevoked = false, facultyId = null } = {}) {
    const conds = [];
    const params = [];
    if (!includeRevoked) conds.push('ce.revoked_at IS NULL');
    if (facultyId) { conds.push('ce.faculty_id = ?'); params.push(facultyId); }
    return this.rows(
      `SELECT ${COLUMNS} ${FROM} ${conds.length ? `WHERE ${conds.join(' AND ')}` : ''}
        ORDER BY ce.revoked_at IS NULL DESC, ce.starts_on DESC, ce.id DESC`,
      params
    );
  }

  find(id) {
    return this.row(`SELECT ${COLUMNS} ${FROM} WHERE ce.id = ?`, [id]);
  }

  /**
   * Unrevoked exemptions overlapping an inclusive window; a missing bound is
   * open-ended. Newest first, so the first one per faculty member wins.
   */
  findOverlapping({ starts_on, ends_on }, facultyId = null) {
    const conds = ['ce.revoked_at IS NULL'];
    const params = [];
    if (ends_on)   { conds.push('ce.starts_on <= ?'); params.push(ends_on); }
    if (starts_on) { conds.push('ce.ends_on >= ?');   params.push(starts_on); }
    if (facultyId) { conds.push('ce.faculty_id = ?'); params.push(facultyId); }
    return this.rows(
      `SELECT ${COLUMNS} ${FROM} WHERE ${conds.join(' AND ')} ORDER BY ce.created_at DESC, ce.id DESC`,
      params
    );
  }

  async create(e, userId) {
    const result = await this.run(
      `INSERT INTO compliance_exemptions
         (faculty_id, starts_on, ends_on, reason, min_proposals, min_publications, min_completed_papers, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [e.faculty_id, e.starts_on, e.ends_on, e.reason, e.min_proposals, e.min_publications, e.min_completed_papers, userId]
    );
    return result.insertId;
  }

  revoke(id, userId) {
    return this.run(
      'UPDATE compliance_exemptions SET revoked_at = NOW(), revoked_by = ? WHERE id = ? AND revoked_at IS NULL',
      [userId, id]
    );
  }

  facultyExists(id) {
    return this.value('SELECT COUNT(*) FROM faculty WHERE id = ?', [id]).then(n => Number(n) > 0);
  }
}

module.exports = new ComplianceExemptionRepository();
