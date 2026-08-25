const audit = require('../repositories/auditRepository');
const { parsePagination, buildMeta } = require('../core/pagination');

/**
 * Audit trail — read only.
 *
 * Every create/update/delete has been written to `audit_log` for a long time,
 * but nothing could read it (audit finding A-16). A compliance trail nobody can
 * consult is not a compliance trail. The table is append-only, so there is
 * deliberately no write path here.
 */

/** Turns the query string into a WHERE clause both the count and the page share. */
function buildFilters(query) {
  const conds  = [];
  const params = [];

  if (query.entity) { conds.push('a.entity = ?'); params.push(query.entity); }
  if (query.action) { conds.push('a.action = ?'); params.push(query.action); }

  const userId = parseInt(query.user_id, 10);
  if (!Number.isNaN(userId) && query.user_id) { conds.push('a.user_id = ?'); params.push(userId); }

  const entityId = parseInt(query.entity_id, 10);
  if (!Number.isNaN(entityId) && query.entity_id) { conds.push('a.entity_id = ?'); params.push(entityId); }

  if (query.from) { conds.push('a.created_at >= ?'); params.push(query.from); }
  if (query.to)   { conds.push('a.created_at < DATE_ADD(?, INTERVAL 1 DAY)'); params.push(query.to); }

  return { where: conds.length ? `WHERE ${conds.join(' AND ')}` : '', params };
}

const AuditService = {
  async list(query) {
    const pagination = parsePagination(query, { defaultPerPage: 50, maxPerPage: 200 });
    const { where, params } = buildFilters(query);

    const total = await audit.count(where, params);
    const rows  = await audit.findPage(where, params, pagination);
    const [entities, actions] = await Promise.all([
      audit.distinctEntities(),
      audit.distinctActions(),
    ]);

    return {
      data: rows.map(r => ({ ...r, user_name: (r.user_name || '').trim() || null })),
      meta: buildMeta(total, pagination),
      filters: {
        entities: entities.map(r => r.entity),
        actions:  actions.map(r => r.action),
      },
    };
  },
};

module.exports = AuditService;
