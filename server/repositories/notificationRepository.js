const { BaseRepository } = require('../data/BaseRepository');

/** The user-facing notification inbox. */
class NotificationRepository extends BaseRepository {
  constructor() {
    super('notifications');
  }

  countForUser(userId) {
    return this.value('SELECT COUNT(*) AS total FROM notifications WHERE user_id = ?', [userId]);
  }

  countUnreadForUser(userId) {
    return this.value('SELECT COUNT(*) AS unread FROM notifications WHERE user_id = ? AND is_read = 0', [userId]);
  }

  findPageForUser(userId, { perPage, offset }) {
    return this.rows(
      'SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ? OFFSET ?',
      [userId, perPage, offset]
    );
  }

  markAllRead(userId) {
    return this.run('UPDATE notifications SET is_read=1 WHERE user_id=?', [userId]);
  }

  /** Scoped by user_id as well as id — a notification is only ever the owner's to touch. */
  markRead(id, userId) {
    return this.run('UPDATE notifications SET is_read=1 WHERE id=? AND user_id=?', [id, userId]);
  }

  remove(id, userId) {
    return this.run('DELETE FROM notifications WHERE id=? AND user_id=?', [id, userId]);
  }
}

module.exports = new NotificationRepository();
