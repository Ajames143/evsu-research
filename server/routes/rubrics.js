const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { appErrors } = require('../core/http/handlers');
const RubricController = require('../controllers/rubricController');

/**
 * Scoring rubric routes.
 *
 * Reading is open to any authenticated user — a reviewer needs the criteria to
 * score against, and a proponent is entitled to know what they are judged on.
 * Everything that changes an instrument is admin-only.
 */
router.use(verifyToken);

const admin = requireRole('admin');

router.get('/', RubricController.list);
router.post('/',   admin, auditLog('create', 'rubric'), RubricController.create);
router.put('/:id', admin, auditLog('update', 'rubric'), RubricController.update);

router.post('/:id/clone',      admin, auditLog('create', 'rubric'), RubricController.clone);
router.post('/:id/activate',   admin, auditLog('update', 'rubric'), RubricController.activate);
router.post('/:id/deactivate', admin, auditLog('update', 'rubric'), RubricController.deactivate);

router.use(appErrors);

module.exports = router;
