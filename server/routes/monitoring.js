const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const MonitoringController = require('../controllers/monitoringController');

/**
 * Monitoring & Evaluation routes.
 *
 * The submission overview is admin-only: it is the oversight view of every
 * researcher's work, including how long each submission has sat in its stage.
 * The Needs Attention queue is ORME's working list, so ORME Staff read it too.
 */
router.use(verifyToken);

router.get('/queue',         requireRole('admin', 'staff'), MonitoringController.queue);
router.get('/queue/summary', requireRole('admin', 'staff'), MonitoringController.queueSummary);

router.get('/',        requireRole('admin'), MonitoringController.list);
router.get('/summary', requireRole('admin'), MonitoringController.summary);

module.exports = router;
