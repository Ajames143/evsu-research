const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const MonitoringController = require('../controllers/monitoringController');

/**
 * Monitoring & Evaluation routes.
 *
 * Admin-only: this is the oversight view of every researcher's work, including
 * the score spread and how long each submission has sat in its current stage.
 */
router.use(verifyToken, requireRole('admin'));

router.get('/',        MonitoringController.list);
router.get('/summary', MonitoringController.summary);

module.exports = router;
