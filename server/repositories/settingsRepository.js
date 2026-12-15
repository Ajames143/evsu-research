const { BaseRepository } = require('../data/BaseRepository');

/** The signed-in user's own account, profile and preferences. */
class SettingsRepository extends BaseRepository {
  constructor() {
    super('users');
  }

  findAccount(userId) {
    return this.row(
      'SELECT id, email, role, position, last_login, created_at FROM users WHERE id=? AND deleted_at IS NULL',
      [userId]
    );
  }

  /** Name and photo of an account with no faculty row (migration 111). */
  findAccountProfile(userId) {
    return this.row('SELECT first_name, last_name, photo FROM account_profiles WHERE user_id=?', [userId]);
  }

  saveAccountProfileName(userId, firstName, lastName) {
    return this.run(
      `INSERT INTO account_profiles (user_id, first_name, last_name) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE first_name = VALUES(first_name), last_name = VALUES(last_name), updated_at = NOW()`,
      [userId, firstName, lastName]
    );
  }

  setAccountPhoto(userId, filename) {
    return this.run(
      `INSERT INTO account_profiles (user_id, photo) VALUES (?, ?)
       ON DUPLICATE KEY UPDATE photo = VALUES(photo), updated_at = NOW()`,
      [userId, filename]
    );
  }

  findProfile(userId) {
    return this.row(
      `SELECT i.*, d.name AS department_name FROM faculty i
       LEFT JOIN departments d ON d.id = i.department_id WHERE i.user_id=?`,
      [userId]
    );
  }

  /** The M&E Officer's name (migration 108). */
  findOfficerProfile(userId) {
    return this.row('SELECT first_name, last_name FROM monitoring_officer_profiles WHERE user_id=?', [userId]);
  }

  /** Rename only. Matches zero rows when the account has no faculty profile. */
  updateFacultyName(userId, firstName, lastName) {
    return this.run(
      'UPDATE faculty SET first_name=?, last_name=?, updated_at=NOW() WHERE user_id=?',
      [firstName, lastName, userId]
    );
  }

  saveOfficerProfile(userId, firstName, lastName) {
    return this.run(
      `INSERT INTO monitoring_officer_profiles (user_id, first_name, last_name)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE first_name = VALUES(first_name), last_name = VALUES(last_name), updated_at = NOW()`,
      [userId, firstName, lastName]
    );
  }

  findNotificationPrefs(userId) {
    return this.row(
      'SELECT proposal_updates, progress_reminders, announcements FROM user_notification_prefs WHERE user_id=?',
      [userId]
    );
  }

  updateProfile(userId, sets, params) {
    return this.run(`UPDATE faculty SET ${sets.join(', ')} WHERE user_id=?`, [...params, userId]);
  }

  findPhoto(userId) {
    return this.row('SELECT photo FROM faculty WHERE user_id=?', [userId]);
  }

  setPhoto(userId, filename) {
    return this.run('UPDATE faculty SET photo=?, updated_at=NOW() WHERE user_id=?', [filename, userId]);
  }

  findPasswordHash(userId) {
    return this.row('SELECT password FROM users WHERE id=?', [userId]);
  }

  setPassword(userId, hash) {
    return this.run('UPDATE users SET password=?, updated_at=NOW() WHERE id=?', [hash, userId]);
  }

  findTokenVersion(userId) {
    return this.value('SELECT token_version FROM users WHERE id=?', [userId]);
  }

  /** Upsert into user_notification_prefs (created by migration 008). */
  saveNotificationPrefs(userId, { proposalUpdates, progressReminders, announcements }) {
    return this.run(
      `INSERT INTO user_notification_prefs (user_id, proposal_updates, progress_reminders, announcements, updated_at)
       VALUES (?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE
         proposal_updates   = VALUES(proposal_updates),
         progress_reminders = VALUES(progress_reminders),
         announcements      = VALUES(announcements),
         updated_at         = NOW()`,
      [userId, proposalUpdates, progressReminders, announcements]
    );
  }
}

module.exports = new SettingsRepository();
