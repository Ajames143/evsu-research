const { BaseRepository } = require('../data/BaseRepository');

/** User accounts and the faculty profile some of them carry. */
class UserRepository extends BaseRepository {
  constructor() {
    super('users');
  }

  count(where, params) {
    return this.value(
      `SELECT COUNT(*) AS total FROM users u
       LEFT JOIN faculty i ON u.id = i.user_id
       LEFT JOIN external_reviewer_profiles erp ON u.id = erp.user_id
       LEFT JOIN ethics_reviewer_profiles ercp ON u.id = ercp.user_id
       LEFT JOIN monitoring_officer_profiles mop ON u.id = mop.user_id
       LEFT JOIN account_profiles ap ON u.id = ap.user_id ${where}`,
      params
    );
  }

  findPage(where, params, { perPage, offset }) {
    return this.rows(
      `SELECT u.id, u.email, u.role, u.position, u.employment_status, u.scope_campus, u.scope_college, u.scope_department_id,
              (SELECT sd.name FROM departments sd WHERE sd.id = u.scope_department_id) AS scope_department,
              u.is_active, u.last_login, u.created_at,
              i.id AS faculty_id,
              COALESCE(i.first_name, erp.first_name, ercp.first_name, mop.first_name, ap.first_name) AS first_name,
              COALESCE(i.last_name, erp.last_name, ercp.last_name, mop.last_name, ap.last_name) AS last_name,
              COALESCE(erp.institution, ercp.institution) AS external_institution,
              COALESCE(i.photo, ap.photo) AS photo, i.department_id, i.is_mentor,
              COALESCE(i.academic_rank, erp.academic_rank) AS academic_rank, i.campus, d.name AS department,
              i.program_id, (SELECT pg.name FROM programs pg WHERE pg.id = i.program_id) AS program,
              -- Designation derived from schools.head_faculty_id (migration
              -- 071). A subquery, not a join: someone heading two schools
              -- must not duplicate their account row in this list.
              (SELECT GROUP_CONCAT(s.name ORDER BY s.sort_order, s.name SEPARATOR ', ')
                 FROM schools s WHERE s.head_faculty_id = i.id) AS head_of_schools
       FROM users u
       LEFT JOIN faculty i ON u.id = i.user_id
       LEFT JOIN external_reviewer_profiles erp ON u.id = erp.user_id
       LEFT JOIN ethics_reviewer_profiles ercp ON u.id = ercp.user_id
       LEFT JOIN monitoring_officer_profiles mop ON u.id = mop.user_id
       LEFT JOIN account_profiles ap ON u.id = ap.user_id
       LEFT JOIN departments d ON i.department_id = d.id
       ${where} ORDER BY u.created_at DESC LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );
  }

  /** Account totals across the whole system, unaffected by the list filters. */
  stats() {
    return this.row(`
      SELECT COUNT(*) AS total,
             SUM(is_active = 1) AS active,
             SUM(is_active = 0) AS inactive
      FROM users WHERE deleted_at IS NULL
    `);
  }

  /**
   * Live account ids for the given roles — the recipient list behind a
   * broadcast. Placeholders are generated from the array so the roles stay
   * parameterised rather than interpolated.
   */
  findActiveIdsByRoles(roles) {
    const placeholders = roles.map(() => '?').join(',');
    return this.rows(
      `SELECT id FROM users
        WHERE role IN (${placeholders}) AND is_active = 1 AND deleted_at IS NULL`,
      roles
    );
  }

  findByEmail(email) {
    return this.row('SELECT id FROM users WHERE email = ?', [email]);
  }

  findOtherWithEmail(email, userId) {
    return this.row('SELECT id FROM users WHERE email = ? AND id != ?', [email, userId]);
  }

  findRoleAndEmail(userId) {
    return this.row('SELECT role, email, is_active, employment_status FROM users WHERE id = ? AND deleted_at IS NULL', [userId]);
  }

  async createAccount({ email, passwordHash, role, position, employmentStatus = null, scopeCampus = null, scopeCollege = null, scopeDepartmentId = null }, conn) {
    const result = await this.run(
      'INSERT INTO users(email,password,role,position,employment_status,scope_campus,scope_college,scope_department_id,is_active,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,1,NOW(),NOW())',
      [email, passwordHash, role, position, employmentStatus, scopeCampus, scopeCollege, scopeDepartmentId],
      conn
    );
    return result.insertId;
  }

  updateAccount(userId, sets, params) {
    return this.run(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, [...params, userId]);
  }

  toggleActive(userId) {
    return this.run('UPDATE users SET is_active = NOT is_active, updated_at=NOW() WHERE id=?', [userId]);
  }

  softDelete(userId) {
    return this.run('UPDATE users SET deleted_at=NOW(), updated_at=NOW() WHERE id=?', [userId]);
  }

  // ── The faculty profile attached to an account ────────────────────────────

  findProfileByUser(userId) {
    return this.row('SELECT user_id FROM faculty WHERE user_id = ?', [userId]);
  }

  createProfile({ userId, departmentId, programId, firstName, lastName, isMentor, academicRank, campus }, conn) {
    return this.run(
      `INSERT INTO faculty(user_id, department_id, program_id, first_name, last_name, is_mentor,
                           academic_rank, campus, created_at, updated_at)
       VALUES(?,?,?,?,?,?,?,?,NOW(),NOW())`,
      [userId, departmentId, programId ?? null, firstName, lastName, isMentor, academicRank, campus], conn
    );
  }

  /** `programId` undefined leaves the program as it is; null clears it. */
  updateProfile({ userId, departmentId, programId, firstName, lastName, isMentor, academicRank, campus }) {
    const program = programId === undefined ? '' : 'program_id = ?, ';
    const programParam = programId === undefined ? [] : [programId];
    return this.run(
      `UPDATE faculty SET first_name = ?, last_name = ?, department_id = ?, ${program}is_mentor = ?,
              academic_rank = ?, campus = ?, updated_at = NOW()
       WHERE user_id = ?`,
      [firstName, lastName, departmentId, ...programParam, isMentor, academicRank, campus, userId]
    );
  }

  createExternalReviewerProfile({ userId, firstName, lastName, institution, academicRank }, conn) {
    return this.run(
      `INSERT INTO external_reviewer_profiles(user_id, first_name, last_name, institution, academic_rank)
       VALUES(?,?,?,?,?)`,
      [userId, firstName, lastName, institution || null, academicRank || null],
      conn
    );
  }

  createEthicsReviewerProfile({ userId, firstName, lastName, institution }, conn) {
    return this.run(
      `INSERT INTO ethics_reviewer_profiles(user_id, first_name, last_name, institution)
       VALUES(?,?,?,?)`,
      [userId, firstName, lastName, institution || null],
      conn
    );
  }

  updateExternalReviewerProfile({ userId, firstName, lastName, institution, academicRank }) {
    return this.run(
      `INSERT INTO external_reviewer_profiles(user_id, first_name, last_name, institution, academic_rank)
       VALUES(?,?,?,?,?)
       ON DUPLICATE KEY UPDATE first_name = VALUES(first_name), last_name = VALUES(last_name),
                               institution = VALUES(institution), academic_rank = VALUES(academic_rank), updated_at = NOW()`,
      [userId, firstName, lastName, institution || null, academicRank || null]
    );
  }

  /** Rename only, for an account whose faculty row is not otherwise edited here. */
  updateFacultyName({ userId, firstName, lastName }) {
    return this.run(
      'UPDATE faculty SET first_name = ?, last_name = ?, updated_at = NOW() WHERE user_id = ?',
      [firstName, lastName, userId]
    );
  }

  /** The M&E Officer's name (migration 108). Insert or update in one call. */
  saveOfficerProfile({ userId, firstName, lastName }, conn) {
    return this.run(
      `INSERT INTO monitoring_officer_profiles(user_id, first_name, last_name)
       VALUES(?,?,?)
       ON DUPLICATE KEY UPDATE first_name = VALUES(first_name), last_name = VALUES(last_name), updated_at = NOW()`,
      [userId, firstName, lastName],
      conn
    );
  }

  updateEthicsReviewerProfile({ userId, firstName, lastName, institution }) {
    return this.run(
      `INSERT INTO ethics_reviewer_profiles(user_id, first_name, last_name, institution)
       VALUES(?,?,?,?)
       ON DUPLICATE KEY UPDATE first_name = VALUES(first_name), last_name = VALUES(last_name),
                               institution = VALUES(institution), updated_at = NOW()`,
      [userId, firstName, lastName, institution || null]
    );
  }
}

module.exports = new UserRepository();
