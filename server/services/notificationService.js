const db = require('../config/db');
const { logger } = require('../utils/logger');

/**
 * Centralized notification service.
 * Fixes legacy PHP links and provides a clean API for creating notifications.
 */
const NotificationService = {
  /**
   * Create a single notification.
   * @param {object} opts
   * @param {number} opts.userId  - Target user ID
   * @param {string} opts.title   - Notification title
   * @param {string} opts.message - Notification body
   * @param {string} [opts.icon]  - FontAwesome icon class (e.g. 'fa-check-circle')
   * @param {string} [opts.link]  - In-app link (e.g. '/proposals/123')
   */
  async notify({ userId, title, message, icon = 'fa-bell', link = '' }) {
    try {
      await db.query(
        'INSERT INTO notifications(user_id, title, message, icon, link, is_read, created_at) VALUES(?,?,?,?,?,0,NOW())',
        [userId, title, message, icon, link]
      );
    } catch (err) {
      logger.error('Failed to create notification', { userId, title, error: err.message });
    }
  },

  /**
   * Send a notification to multiple users.
   */
  async notifyBulk(userIds, { title, message, icon = 'fa-bell', link = '' }) {
    const promises = userIds.map(userId =>
      this.notify({ userId, title, message, icon, link })
    );
    await Promise.allSettled(promises);
  },

  /**
   * Send a proposal status change notification to the proposal owner.
   * @param {number} proposalId
   * @param {string} action - 'approve', 'reject', 'revise', 'ongoing', 'completed', 'submitted'
   */
  async notifyProposalStatusChange(proposalId, action) {
    const MESSAGES = {
      approve:   { title: 'Proposal Approved',             icon: 'fa-check-circle' },
      reject:    { title: 'Proposal Rejected',             icon: 'fa-times-circle' },
      revise:    { title: 'Revision Requested',            icon: 'fa-exclamation-triangle' },
      ongoing:   { title: 'Research Marked as Ongoing',    icon: 'fa-spinner' },
      completed: { title: 'Research Marked as Completed',  icon: 'fa-flag-checkered' },
      submitted: { title: 'Proposal Submitted for Review', icon: 'fa-paper-plane' },
    };

    const cfg = MESSAGES[action];
    if (!cfg) return;

    try {
      const [[proposal]] = await db.query(
        `SELECT rp.title, i.user_id
         FROM research_proposals rp
         JOIN instructors i ON rp.instructor_id = i.id
         WHERE rp.id = ?`,
        [proposalId]
      );
      if (!proposal) return;

      const truncTitle = proposal.title.length > 60
        ? proposal.title.substring(0, 60) + '…'
        : proposal.title;

      await this.notify({
        userId:  proposal.user_id,
        title:   cfg.title,
        message: `Your proposal "${truncTitle}" — ${cfg.title.toLowerCase()}.`,
        icon:    cfg.icon,
        link:    `/proposals/${proposalId}`,
      });
    } catch (err) {
      logger.error('Failed to send proposal notification', { proposalId, action, error: err.message });
    }
  },

  /**
   * Notify reviewers (admins/coordinators) about a new submission.
   */
  async notifyReviewersNewSubmission(proposalId) {
    try {
      const [[proposal]] = await db.query(
        `SELECT rp.title, i.first_name, i.last_name
         FROM research_proposals rp
         JOIN instructors i ON rp.instructor_id = i.id
         WHERE rp.id = ?`,
        [proposalId]
      );
      if (!proposal) return;

      const [reviewers] = await db.query(
        "SELECT id FROM users WHERE role IN ('admin','coordinator') AND is_active = 1 AND deleted_at IS NULL"
      );

      const truncTitle = proposal.title.length > 50
        ? proposal.title.substring(0, 50) + '…'
        : proposal.title;

      await this.notifyBulk(
        reviewers.map(r => r.id),
        {
          title:   'New Proposal Submitted',
          message: `${proposal.first_name} ${proposal.last_name} submitted "${truncTitle}".`,
          icon:    'fa-file-alt',
          link:    `/proposals/${proposalId}`,
        }
      );
    } catch (err) {
      logger.error('Failed to notify reviewers', { proposalId, error: err.message });
    }
  },
};

module.exports = NotificationService;
