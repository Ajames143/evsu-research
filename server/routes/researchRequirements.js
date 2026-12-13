const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const ResearchRequirementController = require('../controllers/researchRequirementController');

/**
 * Rank-based research output thresholds, set by the RMEO Head, and the
 * compliance dashboard computed from them. The two `/me` reads are open to any
 * authenticated user with a linked faculty record — `/compliance/me` for the
 * credit they have earned, `/quota/me` for whether they may still submit —
 * and everything else is admin-only.
 */
router.use(verifyToken);

router.get('/',              requireRole('admin', 'director'), ResearchRequirementController.list);
router.put('/',               requireRole('admin', 'director'), auditLog('update', 'research_requirements'), ResearchRequirementController.upsertAll);
router.get('/compliance',    requireRole('admin', 'director', 'monitoring_viewer'), ResearchRequirementController.complianceDashboard);
router.get('/compliance/me', ResearchRequirementController.complianceForMe);
// Authorized exemptions and adjusted requirements (migration 086).
router.get('/exemptions',             requireRole('admin', 'director'), ResearchRequirementController.listExemptions);
router.post('/exemptions',            requireRole('admin', 'director'), auditLog('create', 'compliance_exemptions'), ResearchRequirementController.createExemption);
router.patch('/exemptions/:id/revoke', requireRole('admin', 'director'), auditLog('update', 'compliance_exemptions'), ResearchRequirementController.revokeExemption);
router.get('/quota/me',      ResearchRequirementController.quotaForMe);

module.exports = router;
