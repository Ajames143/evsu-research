const db = require('../config/db');
const { logger } = require('../utils/logger');

/**
 * Middleware factory for writing to the audit_log table.
 * It hooks into the response 'finish' event and only logs if the request was successful (2xx or 3xx).
 * 
 * Route handlers can optionally set the following to provide more context:
 * - res.locals.auditEntityId
 * - res.locals.auditOldValues
 * - res.locals.auditNewValues
 * 
 * @param {string} action - Action being performed (e.g., 'create', 'update', 'delete', 'status_change')
 * @param {string} entity - Entity being affected (e.g., 'proposal', 'user')
 */
const auditLog = (action, entity) => {
  return (req, res, next) => {
    res.on('finish', () => {
      // Only log on successful operations
      if (res.statusCode >= 200 && res.statusCode < 400) {
        const userId    = req.user?.id || null;
        const entityId  = res.locals.auditEntityId  || req.params.id || req.body?.id || null;
        const oldValues = res.locals.auditOldValues || null;
        const newValues = res.locals.auditNewValues || req.body || null;
        const ip        = req.ip;
        const userAgent = req.get('user-agent');

        // Safe JSON serialization
        const safeStringify = (val) => {
          if (!val) return null;
          try { return JSON.stringify(val); } catch { return null; }
        };

        db.query(
          `INSERT INTO audit_log 
           (user_id, action, entity, entity_id, old_values, new_values, ip_address, user_agent, created_at) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
          [
            userId,
            action,
            entity,
            entityId,
            safeStringify(oldValues),
            safeStringify(newValues),
            ip,
            userAgent
          ]
        ).catch(err => {
          logger.error('Failed to write audit log', { error: err.message, action, entity });
        });
      }
    });
    next();
  };
};

module.exports = { auditLog };
