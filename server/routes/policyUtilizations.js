const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const PolicyUtilizationController = require('../controllers/policyUtilizationController');

/**
 * Research policy utilization records (migration 091). Listing and adding sit
 * under the research (/api/proposals/:id/policy-utilizations); editing and
 * removing address the record here. Ownership is checked per record in the
 * service.
 */
const writers = requireRole('faculty', 'admin', 'coordinator');

router.use(verifyToken);
router.patch('/:id',  writers, auditLog('update', 'policy_utilization'), PolicyUtilizationController.update);
router.delete('/:id', writers, auditLog('delete', 'policy_utilization'), PolicyUtilizationController.remove);

module.exports = router;
