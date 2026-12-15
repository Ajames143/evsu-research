const { BaseRepository } = require('../data/BaseRepository');

/** Authentication: accounts, login attempts and password reset tokens. */
class AuthRepository extends BaseRepository {
  constructor() {
    super('users');
  }

  /**
   * The account fields every request re-checks behind a JWT. Role, is_active
   * and deleted_at are frozen into a 7-day token at login, so they have to be
   * read live for account lifecycle changes to reach an open session.
   */
  findSessionUser(userId) {
    return this.row(
      'SELECT id, role, position, scope_campus, scope_college, scope_department_id, linked_faculty_id, is_active, deleted_at, token_version FROM users WHERE id = ?',
      [userId]
    );
  }

  /** Invalidates every JWT already issued to this user. */
  bumpTokenVersion(userId, conn) {
    return this.run('UPDATE users SET token_version = token_version + 1 WHERE id = ?', [userId], conn);
  }

  /** Failed sign-ins for this address and source IP inside the lockout window. */
  async countRecentFailures(email, ip, withinMinutes) {
    const row = await this.row(
      `SELECT COUNT(*) AS attempts FROM login_attempts
       WHERE email = ? AND ip_address = ? AND success = 0
       AND created_at > DATE_SUB(NOW(), INTERVAL ? MINUTE)`,
      [email, ip || '', withinMinutes]
    );
    return row.attempts;
  }

  recordLoginAttempt(email, ip, success) {
    return this.run(
      'INSERT INTO login_attempts(email, ip_address, success, created_at) VALUES(?,?,?,NOW())',
      [email, ip, success ? 1 : 0]
    );
  }

  /** The account plus the faculty profile behind it, if it has one. */
  findActiveByEmail(email) {
    return this.row(
      `SELECT u.*, i.id AS instructor_id,
              COALESCE(i.first_name, erp.first_name, ercp.first_name, mop.first_name, ap.first_name) AS first_name,
              COALESCE(i.last_name, erp.last_name, ercp.last_name, mop.last_name, ap.last_name) AS last_name,
              COALESCE(i.photo, ap.photo) AS photo
         FROM users u
         LEFT JOIN faculty i ON u.id = i.user_id
         LEFT JOIN external_reviewer_profiles erp ON u.id = erp.user_id
         LEFT JOIN ethics_reviewer_profiles ercp ON u.id = ercp.user_id
         LEFT JOIN monitoring_officer_profiles mop ON u.id = mop.user_id
         LEFT JOIN account_profiles ap ON u.id = ap.user_id
        WHERE u.email = ? AND u.is_active = 1 AND u.deleted_at IS NULL`,
      [email]
    );
  }

  touchLastLogin(userId) {
    return this.run('UPDATE users SET last_login = NOW() WHERE id = ?', [userId]);
  }

  findDepartment(departmentId) {
    return this.row('SELECT id FROM departments WHERE id = ?', [departmentId]);
  }

  findUserByEmail(email) {
    return this.row('SELECT id, email, is_active, deleted_at FROM users WHERE email = ?', [email]);
  }

  listDepartments() {
    return this.rows('SELECT id,name,college,campus FROM departments ORDER BY name');
  }

  async createAccount({ email, passwordHash }, conn) {
    // is_active deliberately omitted — DB default is 0 (pending email verification).
    const result = await this.run(
      "INSERT INTO users (email,password,role,created_at,updated_at) VALUES(?,?,'faculty',NOW(),NOW())",
      [email, passwordHash],
      conn
    );
    return result.insertId;
  }

  // ── Email verification ────────────────────────────────────────────────────

  createVerificationToken(userId, tokenHash, expiresAt, conn) {
    return this.run(
      'INSERT INTO email_verifications (user_id, token_hash, expires_at) VALUES (?, ?, ?)',
      [userId, tokenHash, expiresAt], conn
    );
  }

  /** Invalidates older unused verification links before issuing a new one. */
  clearUnusedVerificationTokens(userId) {
    return this.run('DELETE FROM email_verifications WHERE user_id = ? AND used_at IS NULL', [userId]);
  }

  findVerificationToken(tokenHash, conn, { forUpdate = false } = {}) {
    return this.row(
      `SELECT id, user_id, expires_at, used_at
         FROM email_verifications
        WHERE token_hash = ?${forUpdate ? ' FOR UPDATE' : ''}`,
      [tokenHash], conn
    );
  }

  markVerificationTokenUsed(tokenId, conn) {
    return this.run(
      'UPDATE email_verifications SET used_at = NOW() WHERE id = ?',
      [tokenId], conn
    );
  }

  activateAccount(userId, conn) {
    return this.run(
      'UPDATE users SET is_active = 1, updated_at = NOW() WHERE id = ?',
      [userId], conn
    );
  }

  createProfile({ userId, departmentId, firstName, lastName }, conn) {
    return this.run(
      'INSERT INTO faculty(user_id,department_id,first_name,last_name,created_at,updated_at) VALUES(?,?,?,?,NOW(),NOW())',
      [userId, departmentId, firstName, lastName],
      conn
    );
  }

  // ── Password reset ────────────────────────────────────────────────────────

  findActiveAccountByEmail(email) {
    return this.row(
      'SELECT id, email FROM users WHERE email = ? AND is_active = 1 AND deleted_at IS NULL',
      [email]
    );
  }

  /** Invalidates any existing unused tokens for this user. */
  clearUnusedResetTokens(userId) {
    return this.run('DELETE FROM password_reset_tokens WHERE user_id = ? AND used_at IS NULL', [userId]);
  }

  createResetToken(userId, tokenHash, expiresAt) {
    return this.run(
      'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)',
      [userId, tokenHash, expiresAt]
    );
  }

  findNameForUser(userId) {
    return this.row('SELECT first_name, last_name FROM faculty WHERE user_id = ?', [userId]);
  }

  findResetToken(tokenHash, conn, { forUpdate = false } = {}) {
    return this.row(
      `SELECT prt.id, prt.user_id, prt.expires_at, prt.used_at
         FROM password_reset_tokens prt
        WHERE prt.token_hash = ?${forUpdate ? ' FOR UPDATE' : ''}`,
      [tokenHash], conn
    );
  }

  setPassword(userId, passwordHash, conn) {
    return this.run('UPDATE users SET password = ?, updated_at = NOW() WHERE id = ?', [passwordHash, userId], conn);
  }

  markResetTokenUsed(tokenId, conn) {
    return this.run('UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ?', [tokenId], conn);
  }
}

module.exports = new AuthRepository();
