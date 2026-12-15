const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { OVERSIGHT_ROLES } = require('../utils/scope');
const { exportLimiter } = require('../middleware/rateLimiter');
const DashboardController = require('../controllers/dashboardController');

/** Dashboard routes. */
router.use(verifyToken);

router.get('/stats', DashboardController.stats);
router.get('/research-progress', DashboardController.researchProgress);
// Scoped the same as /stats, so faculty export only their own proposals.
router.get('/export', exportLimiter, DashboardController.exportRecent);

// Oversight roles only — the analytics figures are unscoped by design, so a
// faculty user must never reach this route.
router.get('/analytics', requireRole(...OVERSIGHT_ROLES), DashboardController.analytics);

module.exports = router;
