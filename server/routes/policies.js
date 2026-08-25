const router = require('express').Router();
const { verifyToken, requireRole } = require('../middleware/auth');
const { auditLog } = require('../middleware/auditLog');
const { uploadDocument } = require('../middleware/policyUpload');
const PolicyController = require('../controllers/policyController');
const { MANAGER_ROLES } = require('../utils/scope');

/**
 * Policy register routes.
 *
 * Staff and director read the published set like everyone else, but only the
 * office that issues policies maintains them. Deleting is admin-only.
 */
router.use(verifyToken);

router.get('/',    PolicyController.list);
router.get('/:id', PolicyController.find);

// multipart/form-data; the attachment field is `document`.
router.post('/',
  requireRole(...MANAGER_ROLES),
  uploadDocument,
  auditLog('create', 'policy'),
  PolicyController.create);

router.put('/:id',
  requireRole(...MANAGER_ROLES),
  uploadDocument,
  auditLog('update', 'policy'),
  PolicyController.update);

router.delete('/:id', requireRole('admin'), auditLog('delete', 'policy'), PolicyController.remove);

module.exports = router;
