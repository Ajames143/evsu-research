const OrgUnitService = require('../services/orgUnitService');
const { envelope } = require('../core/http/handlers');
const { sendSuccess } = require('../utils/response');
const { toId } = require('../core/ids');
const { kindOf } = require('../domain/orgUnit');

/**
 * HTTP boundary for campuses and schools.
 *
 * The kind comes from the mounted route (routes/campuses.js, routes/schools.js)
 * via `req.orgKind`, never from the request body — the two resources differ
 * only in which table they read, so one controller serves both.
 */
const label = (kind) => kindOf(kind)?.label || 'Organisational unit';

const OrgUnitController = {
  list: envelope('Failed to fetch organisational units')(async (req, res) => {
    const rows = await OrgUnitService.list(req.orgKind, req.user, req.query);
    return sendSuccess(res, { units: rows });
  }),

  create: envelope('Failed to create organisational unit')(async (req, res) => {
    const unit = await OrgUnitService.create(req.orgKind, req.body);
    return sendSuccess(res, unit, { message: `${label(req.orgKind)} created`, status: 201 });
  }),

  update: envelope('Failed to update organisational unit')(async (req, res) => {
    const id = toId(req.params.id, 'id', 'Invalid id');
    const result = await OrgUnitService.update(req.orgKind, id, req.body);
    return sendSuccess(res, result, { message: `${label(req.orgKind)} updated` });
  }),

  toggleActive: envelope('Failed to update organisational unit')(async (req, res) => {
    const id = toId(req.params.id, 'id', 'Invalid id');
    const isActive = Boolean(req.body.is_active);
    await OrgUnitService.setActive(req.orgKind, id, isActive);
    return sendSuccess(res, {}, { message: `${label(req.orgKind)} ${isActive ? 'enabled' : 'disabled'}` });
  }),

  remove: envelope('Failed to delete organisational unit')(async (req, res) => {
    const id = toId(req.params.id, 'id', 'Invalid id');
    await OrgUnitService.remove(req.orgKind, id);
    return sendSuccess(res, {}, { message: `${label(req.orgKind)} deleted` });
  }),
};

module.exports = OrgUnitController;
