const { BaseRepository } = require('../data/BaseRepository');

/** Read side of the append-only audit_log table (migration 019). */
class AuditRepository extends BaseRepository {
  constructor() {
    super('audit_log');
  }

  /**
   * Append one entry. Values arrive already serialised and redacted — this
   * layer writes what it is handed.
   */
  create({ userId, action, entity, entityId, oldValues, newValues, ip, userAgent }) {
    return this.run(
      `INSERT INTO audit_log
           (user_id, action, entity, entity_id, old_values, new_values, ip_address, user_agent, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [userId, action, entity, entityId, oldValues, newValues, ip, userAgent]
    );
  }

  count(where, params) {
    return this.value(`SELECT COUNT(*) AS total FROM audit_log a ${where}`, params);
  }

  findPage(where, params, { perPage, offset }) {
    return this.rows(
      `SELECT a.id, a.action, a.entity, a.entity_id, a.old_values, a.new_values,
              a.ip_address, a.user_agent, a.created_at,
              a.user_id, u.email AS user_email, u.role AS user_role,
              CONCAT(COALESCE(f.first_name,''), ' ', COALESCE(f.last_name,'')) AS user_name
         FROM audit_log a
         LEFT JOIN users u   ON u.id = a.user_id
         LEFT JOIN faculty f ON f.user_id = u.id
         ${where}
         ORDER BY a.created_at DESC, a.id DESC
         LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );
  }

  /** Distinct values behind the filter dropdowns. */
  distinctEntities() {
    return this.rows('SELECT DISTINCT entity FROM audit_log ORDER BY entity');
  }

  distinctActions() {
    return this.rows('SELECT DISTINCT action FROM audit_log ORDER BY action');
  }
}

module.exports = new AuditRepository();
