const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const UpdateCycleController = require('../controllers/updateCycleController');

/**
 * Faculty Update Cycle. The ORME Head opens and closes cycles; ORME Staff read
 * the roster; faculty answer their own records. Ownership of each record is
 * checked in the service.
 */
router.use(verifyToken);

// Faculty — declared before /:id so "mine" is not read as an id.
router.get('/mine', requireRole('faculty'), UpdateCycleController.mine);
router.post('/mine/records/:type/:id', requireRole('faculty'),
  auditLog('confirm', 'update_cycle_record'), UpdateCycleController.confirm);
router.post('/mine/submit', requireRole('faculty'),
  auditLog('submit', 'update_cycle'), UpdateCycleController.submit);

// ORME
router.get('/',            requireRole('admin', 'staff'), UpdateCycleController.list);
router.get('/:id/roster',  requireRole('admin', 'staff'), UpdateCycleController.roster);
router.post('/',           requireRole('admin'), auditLog('create', 'update_cycle'), UpdateCycleController.create);
router.patch('/:id',       requireRole('admin'), auditLog('update', 'update_cycle'), UpdateCycleController.update);
router.post('/:id/close',  requireRole('admin'), auditLog('close', 'update_cycle'), UpdateCycleController.close);

module.exports = router;
