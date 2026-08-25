const notifications = require('../repositories/notificationRepository');
const { parsePagination, buildMeta } = require('../core/pagination');

/**
 * The recipient's view of their own notifications.
 *
 * Distinct from services/notificationService.js, which is the *delivery* side
 * (creating notifications and pushing them over Socket.IO). This is the read
 * and acknowledge side.
 */
const NotificationInboxService = {
  async list(userId, query) {
    const pagination = parsePagination(query, { defaultPerPage: 50, maxPerPage: 100 });

    const total  = await notifications.countForUser(userId);
    const rows   = await notifications.findPageForUser(userId, pagination);
    const unread = await notifications.countUnreadForUser(userId);

    return { notifications: rows, unread, meta: buildMeta(total, pagination) };
  },

  markAllRead(userId) {
    return notifications.markAllRead(userId);
  },

  markRead(id, userId) {
    return notifications.markRead(id, userId);
  },

  remove(id, userId) {
    return notifications.remove(id, userId);
  },
};

module.exports = NotificationInboxService;
