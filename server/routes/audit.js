const router = require('express').Router();
const db     = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');

/**
 * Audit log — read side.
 *
 * Every create/update/delete/status-change has been written to `audit_log` for
 * a long time, but nothing could read it: there was no endpoint, no page and no
 * export (audit finding A-16). A compliance trail nobody can consult is not a
 * compliance trail.
 *
 * Admin-only. The table is append-only (migration 019), so there is deliberately
 * no write, edit or delete endpoint here.
 */
router.use(verifyToken, requireRole('admin'));

// GET /api/audit — paginated, filterable trail
router.get('/', async (req, res, next) => {
  try {
    const page    = Math.max(1, parseInt(req.query.page, 10) || 1);
    const perPage = Math.min(parseInt(req.query.per_page, 10) || 50, 200);
    const offset  = (page - 1) * perPage;

    const conds  = [];
    const params = [];

    if (req.query.entity) { conds.push('a.entity = ?'); params.push(req.query.entity); }
    if (req.query.action) { conds.push('a.action = ?'); params.push(req.query.action); }
    if (req.query.user_id) {
      const uid = parseInt(req.query.user_id, 10);
      if (!Number.isNaN(uid)) { conds.push('a.user_id = ?'); params.push(uid); }
    }
    if (req.query.entity_id) {
      const eid = parseInt(req.query.entity_id, 10);
      if (!Number.isNaN(eid)) { conds.push('a.entity_id = ?'); params.push(eid); }
    }
    if (req.query.from) { conds.push('a.created_at >= ?'); params.push(req.query.from); }
    if (req.query.to)   { conds.push('a.created_at < DATE_ADD(?, INTERVAL 1 DAY)'); params.push(req.query.to); }

    const where = conds.length ? 'WHERE ' + conds.join(' AND ') : '';

    const [[{ total }]] = await db.query(
      `SELECT COUNT(*) AS total FROM audit_log a ${where}`, params
    );

    const [rows] = await db.query(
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

    // Distinct values for the filter dropdowns.
    const [entities] = await db.query('SELECT DISTINCT entity FROM audit_log ORDER BY entity');
    const [actions]  = await db.query('SELECT DISTINCT action FROM audit_log ORDER BY action');

    res.json({
      data: rows.map(r => ({ ...r, user_name: (r.user_name || '').trim() || null })),
      meta: { total, page, per_page: perPage, last_page: Math.ceil(total / perPage) },
      filters: {
        entities: entities.map(r => r.entity),
        actions:  actions.map(r => r.action),
      },
    });
  } catch (err) { next(err); }
});

module.exports = router;
