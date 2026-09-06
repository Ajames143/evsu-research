const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { OVERSIGHT_ROLES } = require('../utils/scope');
const { exportLimiter } = require('../middleware/rateLimiter');
const ReportController = require('../controllers/reportController');

/**
 * Reporting routes — historical, filterable and exportable, as against the
 * dashboard's "what needs attention right now".
 *
 * Open to every oversight role; the reviewer workload report is for the people
 * who seat panels.
 */
router.use(verifyToken, requireRole(...OVERSIGHT_ROLES));

router.get('/stats',               ReportController.stats);
router.get('/by-department',       ReportController.byDepartment);
router.get('/by-stage',            ReportController.byStage);
router.get('/monthly-trend',       ReportController.monthlyTrend);
router.get('/budget-distribution', ReportController.budgetDistribution);
router.get('/by-year',             ReportController.byYear);
router.get('/turnaround',          ReportController.turnaround);
router.get('/export-excel', exportLimiter, ReportController.exportExcel);

router.get('/reviewer-load', requireRole('admin', 'coordinator'), ReportController.reviewerLoad);

module.exports = router;
