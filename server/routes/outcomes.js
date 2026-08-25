const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const OutcomeController = require('../controllers/outcomeController');

/**
 * Outcome routes — the indicators a proposal promises, the readings logged
 * against them, and its delivery milestones.
 */
router.use(verifyToken);

const contributors = requireRole('faculty', 'admin', 'coordinator');

router.get('/indicators', OutcomeController.listIndicators);
router.post('/indicators',       contributors, auditLog('create', 'indicator'), OutcomeController.createIndicator);
router.patch('/indicators/:id',  contributors, auditLog('update', 'indicator'), OutcomeController.updateIndicator);
router.delete('/indicators/:id', contributors, auditLog('delete', 'indicator'), OutcomeController.deleteIndicator);
router.post('/indicators/:id/readings', contributors, auditLog('create', 'indicator_reading'), OutcomeController.addReading);

router.get('/milestones', OutcomeController.listMilestones);
router.post('/milestones',       contributors, auditLog('create', 'milestone'), OutcomeController.createMilestone);
router.patch('/milestones/:id',  contributors, auditLog('update', 'milestone'), OutcomeController.updateMilestone);
router.delete('/milestones/:id', contributors, auditLog('delete', 'milestone'), OutcomeController.deleteMilestone);

module.exports = router;
