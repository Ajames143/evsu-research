const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const AuditController = require('../controllers/auditController');

/**
 * Audit log routes — admin only, read only.
 */
router.use(verifyToken, requireRole('admin', 'director'));

router.get('/', AuditController.list);

module.exports = router;
