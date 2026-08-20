const db = require('../config/db');
const { logger } = require('../utils/logger');

/**
 * Keys whose values must never reach the audit log.
 *
 * When a route does not set res.locals.auditNewValues the middleware falls back
 * to req.body, so auditing any route that accepts a credential would otherwise
 * write it to a table that is append-only by design and readable by admins.
 * Matching is on the key name, case-insensitively and as a substring, so
 * password / new_password / password_confirm / token / secret are all covered.
 */
const REDACTED_KEYS = ['password', 'token', 'secret', 'authorization', 'cookie'];

function redact(value) {
  if (Array.isArray(value)) return value.map(redact);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      out[k] = REDACTED_KEYS.some(s => k.toLowerCase().includes(s)) ? '[redacted]' : redact(v);
    }
    return out;
  }
  return value;
}

/**
 * Middleware factory for writing to the audit_log table.
 * It hooks into the response 'finish' event and only logs if the request was successful (2xx or 3xx).
 * 
 * Route handlers can optionally set the following to provide more context:
 * - res.locals.auditEntityId
 * - res.locals.auditOldValues
 * - res.locals.auditNewValues
 * - res.locals.auditAction    (overrides `action`, for endpoints that only
 *                              know at runtime what they did — e.g. an upsert
 *                              that either created or updated a row)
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
        const effAction = res.locals.auditAction || action;
        const entityId  = res.locals.auditEntityId  || req.params.id || req.body?.id || null;
        const oldValues = res.locals.auditOldValues || null;
        const newValues = res.locals.auditNewValues || req.body || null;
        const ip        = req.ip;
        const userAgent = req.get('user-agent');

        // Safe JSON serialization, with credentials stripped first.
        const safeStringify = (val) => {
          if (!val) return null;
          try { return JSON.stringify(redact(val)); } catch { return null; }
        };

        db.query(
          `INSERT INTO audit_log 
           (user_id, action, entity, entity_id, old_values, new_values, ip_address, user_agent, created_at) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
          [
            userId,
            effAction,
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

module.exports = { auditLog, redact };
