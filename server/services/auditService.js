const db = require('../config/db');
const { logger } = require('../utils/logger');

/**
 * Audit Logger Service
 * Records significant user actions for compliance and debugging.
 */
const AuditService = {
  /**
   * Log an auditable action.
   * @param {object} opts
   * @param {number}  [opts.userId]    - Acting user's ID
   * @param {string}  opts.action      - e.g. 'create', 'update', 'delete', 'login', 'status_change'
   * @param {string}  opts.entity      - e.g. 'proposal', 'review', 'user'
   * @param {number}  [opts.entityId]  - ID of the affected entity
   * @param {object}  [opts.oldValues] - Previous state (for updates)
   * @param {object}  [opts.newValues] - New state
   * @param {string}  [opts.ip]        - Client IP
   * @param {string}  [opts.userAgent] - Client User-Agent
   */
  async log({ userId, action, entity, entityId, oldValues, newValues, ip, userAgent }) {
    try {
      await db.query(
        `INSERT INTO audit_log (user_id, action, entity, entity_id, old_values, new_values, ip_address, user_agent, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [
          userId || null,
          action,
          entity,
          entityId || null,
          oldValues ? JSON.stringify(oldValues) : null,
          newValues ? JSON.stringify(newValues) : null,
          ip || null,
          userAgent ? userAgent.substring(0, 500) : null,
        ]
      );
    } catch (err) {
      // Don't let audit logging failures break the application
      logger.error('Audit log failed', { action, entity, entityId, error: err.message });
    }
  },

  /**
   * Convenience: log a proposal action.
   */
  async logProposal(userId, action, proposalId, { oldValues, newValues, req } = {}) {
    return this.log({
      userId,
      action,
      entity: 'proposal',
      entityId: proposalId,
      oldValues,
      newValues,
      ip: req?.ip,
      userAgent: req?.get?.('User-Agent'),
    });
  },

  /**
   * Convenience: log a review action.
   */
  async logReview(userId, action, reviewId, { oldValues, newValues, req } = {}) {
    return this.log({
      userId,
      action,
      entity: 'review',
      entityId: reviewId,
      oldValues,
      newValues,
      ip: req?.ip,
      userAgent: req?.get?.('User-Agent'),
    });
  },

  /**
   * Convenience: log a user/auth action.
   */
  async logAuth(userId, action, { req } = {}) {
    return this.log({
      userId,
      action,
      entity: 'auth',
      ip: req?.ip,
      userAgent: req?.get?.('User-Agent'),
    });
  },
};

module.exports = AuditService;
