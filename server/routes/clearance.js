const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { appErrors } = require('../core/http/handlers');
const ClearanceController = require('../controllers/clearanceController');

/**
 * Faculty research clearance.
 *
 * Periods and the roster belong to the RMEO Head and Admin, matching
 * routes/researchRequirements.js — clearance is judged against the same rank
 * thresholds that screen sets. `/me` is open to any authenticated user with a
 * linked faculty record, so a member can see their own standing without being
 * able to see anyone else's.
 */
router.use(verifyToken);

const officeOnly = requireRole('admin', 'director');

// Registered before /periods/:id so "me" is never read as an id.
router.get('/me', ClearanceController.forMe);

router.get('/periods', ClearanceController.listPeriods);
router.post('/periods',
  officeOnly, auditLog('create', 'clearance_period'), ClearanceController.createPeriod);
router.patch('/periods/:id',
  officeOnly, auditLog('update', 'clearance_period'), ClearanceController.updatePeriod);

router.get('/periods/:id/roster', officeOnly, ClearanceController.roster);
router.post('/periods/:id/run',
  officeOnly, auditLog('update', 'clearance_period'), ClearanceController.run);
router.put('/periods/:id/faculty/:facultyId/override',
  officeOnly, auditLog('update', 'faculty_clearance'), ClearanceController.override);

router.use(appErrors);

module.exports = router;
