const { Router } = require('express');
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const OrgUnitController = require('../controllers/orgUnitController');

/**
 * Router factory for the two organisational-unit resources (migration 069).
 *
 * Campuses and schools are the same resource with a different table, so both
 * mount this router with their own `kind`. Reads are open to any authenticated
 * user — every campus/school dropdown in the app needs them — and writes are
 * admin-only, matching routes/categories.js and routes/formOptions.js.
 */
module.exports = function orgUnitRoutes(kind) {
  const router = Router();

  router.use(verifyToken);
  router.use((req, _res, next) => { req.orgKind = kind; next(); });

  router.get('/', OrgUnitController.list);

  router.use(requireRole('admin'));
  router.post('/',             auditLog('create', kind),        OrgUnitController.create);
  router.put('/:id',           auditLog('update', kind),        OrgUnitController.update);
  router.patch('/:id/toggle',  auditLog('toggle_active', kind), OrgUnitController.toggleActive);
  router.delete('/:id',        auditLog('delete', kind),        OrgUnitController.remove);

  return router;
};
