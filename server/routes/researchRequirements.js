const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const ResearchRequirementController = require('../controllers/researchRequirementController');

/**
 * Rank-based research output thresholds, set by the RMEO Head, and the
 * compliance dashboard computed from them. `/compliance/me` is open to any
 * authenticated user with a linked faculty record — everything else is
 * admin-only.
 */
router.use(verifyToken);

router.get('/',              requireRole('admin', 'director'), ResearchRequirementController.list);
router.put('/',               requireRole('admin', 'director'), auditLog('update', 'research_requirements'), ResearchRequirementController.upsertAll);
router.get('/compliance',    requireRole('admin', 'director'), ResearchRequirementController.complianceDashboard);
router.get('/compliance/me', ResearchRequirementController.complianceForMe);

module.exports = router;
