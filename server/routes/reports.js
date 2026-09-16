const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { OVERSIGHT_ROLES } = require('../utils/scope');
const { exportLimiter } = require('../middleware/rateLimiter');
const ReportController = require('../controllers/reportController');
const ProposalController = require('../controllers/proposalController');
const OpportunityController = require('../controllers/opportunityController');
const DecisionSupportService = require('../services/decisionSupportService');
const { handle } = require('../core/http/handlers');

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
// The same export as GET /proposals/export (xlsx unless ?format= says otherwise).
router.get('/export-excel', exportLimiter, ProposalController.export);

router.get('/by-campus',          ReportController.byCampus);
router.get('/by-rank',            ReportController.byRank);
router.get('/by-college',         ReportController.byCollege);
// Official opportunity ratings per pathway (migration 083).
router.get('/opportunities',      OpportunityController.summary);
// Findings and suggested actions, within the user's campus or college (migration 085).
router.get('/decision-support',   handle(async (req, res) => res.json(await DecisionSupportService.overview(req.user))));
router.get('/publication-stats',  ReportController.publicationStats);
router.get('/by-funding-source',  ReportController.byFundingSource);
router.get('/outcomes-monitoring', ReportController.outcomesMonitoring);

router.get('/reviewer-load', requireRole('admin', 'coordinator'), ReportController.reviewerLoad);

module.exports = router;
