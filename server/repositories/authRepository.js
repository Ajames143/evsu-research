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
      'SELECT id, role, position, scope_campus, scope_college, is_active, deleted_at, token_version FROM users WHERE id = ?',
      [userId]
    );
  }

  /** Invalidates every JWT already issued to this user. */
  bumpTokenVersion(userId) {
    return this.run('UPDATE users SET token_version = token_version + 1 WHERE id = ?', [userId]);
  }

  /** Failed sign-ins for this address inside the lockout window. */
  async countRecentFailures(email, withinMinutes) {
    const row = await this.row(
      `SELECT COUNT(*) AS attempts FROM login_attempts
       WHERE email = ? AND success = 0
       AND created_at > DATE_SUB(NOW(), INTERVAL ? MINUTE)`,
      [email, withinMinutes]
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
      `SELECT u.*, i.id AS instructor_id, i.first_name, i.last_name, i.photo
         FROM users u
         LEFT JOIN faculty i ON u.id = i.user_id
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
    return this.row('SELECT id FROM users WHERE email = ?', [email]);
  }

  listDepartments() {
    return this.rows('SELECT id,name,college FROM departments ORDER BY name');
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

  createVerificationToken(userId, tokenHash, expiresAt) {
    return this.run(
      'INSERT INTO email_verifications (user_id, token_hash, expires_at) VALUES (?, ?, ?)',
      [userId, tokenHash, expiresAt]
    );
  }

  findVerificationToken(tokenHash) {
    return this.row(
      `SELECT id, user_id, expires_at, used_at
         FROM email_verifications
        WHERE token_hash = ?`,
      [tokenHash]
    );
  }

  markVerificationTokenUsed(tokenId) {
    return this.run(
      'UPDATE email_verifications SET used_at = NOW() WHERE id = ?',
      [tokenId]
    );
  }

  activateAccount(userId) {
    return this.run(
      'UPDATE users SET is_active = 1, updated_at = NOW() WHERE id = ?',
      [userId]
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

  findResetToken(tokenHash) {
    return this.row(
      `SELECT prt.id, prt.user_id, prt.expires_at, prt.used_at
         FROM password_reset_tokens prt
        WHERE prt.token_hash = ?`,
      [tokenHash]
    );
  }

  setPassword(userId, passwordHash) {
    return this.run('UPDATE users SET password = ?, updated_at = NOW() WHERE id = ?', [passwordHash, userId]);
  }

  markResetTokenUsed(tokenId) {
    return this.run('UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ?', [tokenId]);
  }
}

module.exports = new AuthRepository();
