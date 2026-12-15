const notificationRepository = require('../repositories/notificationRepository');
const settingsRepository = require('../repositories/settingsRepository');
const proposalRepository = require('../repositories/proposalRepository');
const userRepository = require('../repositories/userRepository');
const { logger } = require('../utils/logger');

// Roles that staff the review queue — the audience for a new submission.
const MONITOR_ROLES = ['admin', 'coordinator', 'director'];

// Columns on user_notification_prefs — whitelisted so `category` can never be
// used to interpolate an arbitrary column name into SQL.
const PREF_COLUMNS = new Set(['proposal_updates', 'progress_reminders', 'announcements']);

// Set once from index.js via setIO(io) so notify() can push a live event to
// the recipient's personal socket room ('user_<id>', joined in socketHandlers.js).
let ioInstance = null;

/**
 * Centralized notification service.
 * Fixes legacy PHP links and provides a clean API for creating notifications.
 */
const NotificationService = {
  setIO(io) { ioInstance = io; },

  /**
   * Push a lightweight live event to every admin/coordinator/director
   * dashboard (the 'role:monitors' room, joined in socketHandlers.js).
   * Used for list-level refresh signals (e.g. a proposal was submitted or
   * changed status) — keep payloads minimal, the client should re-fetch
   * rather than trust this as the full record.
   */
  emitToMonitors(event, payload) {
    if (ioInstance) ioInstance.to('role:monitors').emit(event, payload);
  },

  /**
   * Tell every connected (signed-in) client that a kind of record changed.
   * Carries only the kind, never the record: clients re-fetch through the
   * API, which applies each viewer's own permissions. See middleware/liveChanges.js.
   */
  emitDataChanged(entity) {
    if (ioInstance) ioInstance.emit('data_changed', { entity });
  },

  /**
   * Create a single notification.
   * @param {object} opts
   * @param {number} opts.userId  - Target user ID
   * @param {string} opts.title   - Notification title
   * @param {string} opts.message - Notification body
   * @param {string} [opts.icon]  - FontAwesome icon class (e.g. 'fa-check-circle')
   * @param {string} [opts.link]  - In-app link (e.g. '/proposals/123')
   * @param {string} [opts.category] - One of user_notification_prefs' toggle
   *   columns ('proposal_updates' | 'progress_reminders' | 'announcements').
   *   When set, the user's saved preference is checked first; if they've
   *   opted out, no notification is created.
   */
  async notify({ userId, title, message, icon = 'fa-bell', link = '', category = null }) {
    try {
      if (category && PREF_COLUMNS.has(category)) {
        // All three toggles come back in one row and the category is picked in
        // JS, so no column name ever reaches SQL. A user with no saved prefs
        // row is opted in.
        const prefs = await settingsRepository.findNotificationPrefs(userId);
        if (prefs && prefs[category] === 0) return null; // opted out — skip silently
      }

      const result = await notificationRepository.create({ userId, title, message, icon, link });

      const notification = {
        id: result.insertId, user_id: userId, title, message, icon, link,
        is_read: 0, created_at: new Date().toISOString(),
      };
      if (ioInstance) ioInstance.to(`user_${userId}`).emit('notification', notification);
      return notification;
    } catch (err) {
      logger.error('Failed to create notification', { userId, title, error: err.message });
      return null;
    }
  },

  /**
   * Send a notification to multiple users.
   */
  async notifyBulk(userIds, { title, message, icon = 'fa-bell', link = '', category = null }) {
    const promises = userIds.map(userId =>
      this.notify({ userId, title, message, icon, link, category })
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
      reject:    { title: 'Not Approved',                  icon: 'fa-times-circle' },
      defer:     { title: 'Proposal Deferred',             icon: 'fa-clock' },
      complete_review: { title: 'Hearing/Review Completed', icon: 'fa-clipboard-check' },
      revise:    { title: 'Revision Requested',            icon: 'fa-exclamation-triangle' },
      ongoing:   { title: 'Research Marked as Ongoing',    icon: 'fa-spinner' },
      completed: { title: 'Research Marked as Completed',  icon: 'fa-flag-checkered' },
      submitted: { title: 'Proposal Submitted for Review', icon: 'fa-paper-plane' },
      reopen:    { title: 'Reopened for Revision',         icon: 'fa-folder-open' },
      suspend:   { title: 'Research Suspended',            icon: 'fa-circle-pause' },
      resume:    { title: 'Research Resumed',              icon: 'fa-circle-play' },
      terminate: { title: 'Research Terminated',           icon: 'fa-circle-stop' },
    };

    const cfg = MESSAGES[action];
    if (!cfg) return;

    try {
      const proposal = await proposalRepository.findWithProponentUser(proposalId);
      if (!proposal) return;

      const truncTitle = proposal.title.length > 60
        ? proposal.title.substring(0, 60) + '…'
        : proposal.title;

      await this.notify({
        userId:  proposal.user_id,
        title:   cfg.title,
        message: `Your proposal "${truncTitle}" — ${cfg.title.toLowerCase()}.`,
        icon:    cfg.icon,
        link:    `/research/${proposalId}`,
        category: 'proposal_updates',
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
      const proposal = await proposalRepository.findWithProponentUser(proposalId);
      if (!proposal) return;

      const reviewers = await userRepository.findActiveIdsByRoles(MONITOR_ROLES);

      const truncTitle = proposal.title.length > 50
        ? proposal.title.substring(0, 50) + '…'
        : proposal.title;

      await this.notifyBulk(
        reviewers.map(r => r.id),
        {
          title:   'New Proposal Submitted',
          message: `${proposal.first_name} ${proposal.last_name} submitted "${truncTitle}".`,
          icon:    'fa-file-alt',
          link:    `/research/${proposalId}`,
          category: 'proposal_updates',
        }
      );
      const officers = await userRepository.findActiveIdsByRoles(['monitoring_viewer']);
      await this.notifyBulk(officers.map(officer => officer.id), {
        title: 'New Proposal Submitted',
        message: `${proposal.first_name} ${proposal.last_name} submitted "${truncTitle}".`,
        icon: 'fa-file-alt',
        link: `/monitoring/projects/${proposalId}`,
        category: 'proposal_updates',
      });
    } catch (err) {
      logger.error('Failed to notify reviewers', { proposalId, error: err.message });
    }
  },

  /**
   * Notify admins/coordinators about a new research certificate request for a published paper.
   */
  async notifyAdminCertificateRequest(cert, facultyName, paperTitle) {
    try {
      const reviewers = await userRepository.findActiveIdsByRoles(MONITOR_ROLES);
      const title = paperTitle || 'a published paper';
      const truncTitle = title.length > 50 ? title.substring(0, 50) + '…' : title;

      await this.notifyBulk(
        reviewers.map(r => r.id),
        {
          title:    'New Certificate Request',
          message:  `${facultyName || 'Faculty member'} requested a research certificate for "${truncTitle}".`,
          icon:     'fa-certificate',
          link:     '/certificates',
          // Work waiting on the office, not an announcement — see the pickup
          // notice below.
        }
      );
      this.emitToMonitors('certificate:requested', { certificateId: cert.certificate_id, id: cert.id });
    } catch (err) {
      logger.error('Failed to notify admins of certificate request', { certId: cert?.id, error: err.message });
    }
  },

  /**
   * Notify faculty that their research certificate has been generated and is ready for pickup at RMEO.
   */
  async notifyFacultyCertificateReady(userIds, certId, paperTitle, pickupLocation) {
    const recipients = [].concat(userIds).filter(Boolean);
    try {
      const title = paperTitle || 'your published paper';
      const truncTitle = title.length > 50 ? title.substring(0, 50) + '…' : title;

      await this.notifyBulk(recipients, {
        title:    'Certificate Ready for Pickup',
        message:  `Your Research Certificate for "${truncTitle}" is ready for pickup at RMEO (${pickupLocation || 'RMEO Office'}). You can also view and print your official copy online.`,
        icon:     'fa-certificate',
        link:     '/certificates',
        // No category: this is the outcome of something the faculty member
        // asked for, not an announcement, so the announcements toggle must not
        // silence it.
      });
    } catch (err) {
      logger.error('Failed to notify faculty of certificate ready', { recipients, certId, error: err.message });
    }
  },

  /**
   * Notify faculty that their certificate request was rejected/declined with notes.
   */
  async notifyFacultyCertificateRejected(userIds, certId, paperTitle, reason) {
    const recipients = [].concat(userIds).filter(Boolean);
    try {
      const title = paperTitle || 'your published paper';
      const truncTitle = title.length > 50 ? title.substring(0, 50) + '…' : title;

      await this.notifyBulk(recipients, {
        title:    'Certificate Request Declined',
        message:  `Your certificate request for "${truncTitle}" could not be processed: ${reason || 'Incomplete verification'}.`,
        icon:     'fa-times-circle',
        link:     '/certificates',
        // Uncategorised for the same reason as the pickup notice above.
      });
    } catch (err) {
      logger.error('Failed to notify faculty of certificate rejection', { recipients, certId, error: err.message });
    }
  },

  /**
   * Notify admins/coordinators and co-authors when a progress milestone is logged.
   */
  async notifyAdminProgressUpdate(proposalId, { milestone, percentage, remarks, authorName, proposalTitle, authorUserId }) {
    try {
      const title = proposalTitle || 'research';
      const truncTitle = title.length > 55 ? title.substring(0, 55) + '…' : title;
      const who = authorName || 'Research author';

      // 1. Notify Monitors (Admin, Coordinator, Director)
      const monitors = await userRepository.findActiveIdsByRoles(MONITOR_ROLES);
      const monitorUserIds = monitors.map(m => m.id).filter(id => id !== authorUserId);

      await this.notifyBulk(monitorUserIds, {
        title:    `Progress Updated: ${percentage}%`,
        message:  `${who} logged milestone "${milestone}" (${percentage}%) on "${truncTitle}".`,
        icon:     'fa-chart-line',
        link:     `/research/${proposalId}`,
        category: 'proposal_updates',
      });
      this.emitToMonitors('progress:updated', { proposalId, percentage, milestone });

      // 2. Notify other authors on the research team
      const authorRows = await proposalRepository.findAuthorUserIds(proposalId);
      const teammateUserIds = authorRows.map(a => a.user_id).filter(id => id !== authorUserId && !monitorUserIds.includes(id));
      if (teammateUserIds.length > 0) {
        await this.notifyBulk(teammateUserIds, {
          title:    `Research Progress Updated (${percentage}%)`,
          message:  `${who} logged a progress update on "${truncTitle}": ${milestone} (${percentage}%).`,
          icon:     'fa-chart-line',
          link:     `/research/${proposalId}`,
          category: 'proposal_updates',
        });
      }
    } catch (err) {
      logger.error('Failed to notify progress update', { proposalId, error: err.message });
    }
  },

  /**
   * Notify admins/coordinators and co-authors when proposal details are modified.
   */
  async notifyAdminProposalUpdate(proposalId, { editorName, proposalTitle, editorUserId }) {
    try {
      const title = proposalTitle || 'research';
      const truncTitle = title.length > 55 ? title.substring(0, 55) + '…' : title;
      const who = editorName || 'An author';

      const monitors = await userRepository.findActiveIdsByRoles(MONITOR_ROLES);
      const monitorUserIds = monitors.map(m => m.id).filter(id => id !== editorUserId);

      await this.notifyBulk(monitorUserIds, {
        title:    'Proposal Details Updated',
        message:  `${who} updated proposal details for "${truncTitle}".`,
        icon:     'fa-pen-to-square',
        link:     `/research/${proposalId}`,
        category: 'proposal_updates',
      });
      this.emitToMonitors('proposal:updated', { proposalId });

      const authorRows = await proposalRepository.findAuthorUserIds(proposalId);
      const teammateUserIds = authorRows.map(a => a.user_id).filter(id => id !== editorUserId && !monitorUserIds.includes(id));
      if (teammateUserIds.length > 0) {
        await this.notifyBulk(teammateUserIds, {
          title:    'Proposal Details Updated',
          message:  `${who} made updates to your collaborative study "${truncTitle}".`,
          icon:     'fa-pen-to-square',
          link:     `/research/${proposalId}`,
          category: 'proposal_updates',
        });
      }
    } catch (err) {
      logger.error('Failed to notify proposal update', { proposalId, error: err.message });
    }
  },

  /**
   * Notify research authors that an admin is requesting a progress update.
   */
  async notifyAuthorsProgressUpdateRequest(proposalId, { senderName, proposalTitle, customMessage, authorUserIds }) {
    try {
      const title = proposalTitle || 'research';
      const truncTitle = title.length > 55 ? title.substring(0, 55) + '…' : title;
      const msg = customMessage || 'Kindly update the research progress and milestones for this study.';

      await this.notifyBulk(authorUserIds, {
        title:    'Progress Update Requested',
        message:  `${senderName || 'Admin'}: "${msg}" (${truncTitle})`,
        icon:     'fa-clock',
        link:     `/research/${proposalId}`,
        category: 'progress_reminders',
      });
    } catch (err) {
      logger.error('Failed to notify authors of progress update request', { proposalId, error: err.message });
    }
  },
};

module.exports = NotificationService;

