const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const {
  getProject, addEvaluation, editEvaluation, resolveFollowUp, requestUpdate, dashboard, exportProjects,
} = require('../controllers/meOfficerController');
const { exportLimiter } = require('../middleware/rateLimiter');
const MonitoringController = require('../controllers/monitoringController');

/**
 * Monitoring & Evaluation routes.
 *
 * The submission overview is read-only: it is the oversight view of every
 * researcher's work, including how long each submission has sat in its stage.
 * The Needs Attention queue is ORME's working list, so ORME Staff read it too.
 */
router.use(verifyToken);

router.get('/queue',         requireRole('admin', 'staff'), MonitoringController.queue);
router.get('/queue/summary', requireRole('admin', 'staff'), MonitoringController.queueSummary);
router.get('/thresholds',    requireRole('admin', 'staff'), MonitoringController.thresholds);
router.put('/thresholds',    requireRole('admin'), auditLog('update', 'system_settings'), MonitoringController.saveThresholds);

router.get('/',        requireRole('admin', 'monitoring_viewer'), MonitoringController.list);
router.get('/summary', requireRole('admin', 'monitoring_viewer'), MonitoringController.summary);
router.get('/dashboard', requireRole('monitoring_viewer'), dashboard);
router.get('/export', requireRole('monitoring_viewer'), exportLimiter, exportProjects);

router.get('/projects/:id', requireRole('admin', 'monitoring_viewer'), getProject);
router.post('/projects/:id/evaluations', requireRole('monitoring_viewer'),
  auditLog('evaluate', 'proposal'), addEvaluation);
router.patch('/projects/:id/evaluations/:evaluationId', requireRole('monitoring_viewer'),
  auditLog('edit_evaluation', 'proposal'), editEvaluation);
router.post('/projects/:id/request-update', requireRole('monitoring_viewer'),
  auditLog('request_progress_update', 'proposal'), requestUpdate);
router.patch('/projects/:id/evaluations/:evaluationId/resolve', requireRole('monitoring_viewer'),
  auditLog('resolve_evaluation', 'proposal'), resolveFollowUp);

module.exports = router;
