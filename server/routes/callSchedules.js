const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { appErrors } = require('../core/http/handlers');
const CallScheduleController = require('../controllers/callScheduleController');

/** Call calendar routes — the scheduling windows submissions are filed against. */
router.use(verifyToken);

const administrators = requireRole('admin');

// Declared ahead of the generic list route so 'open' is never read as a filter value.
router.get('/open', CallScheduleController.openWindows);
router.get('/', CallScheduleController.list);

router.put('/',       administrators, auditLog('update', 'call_schedule'), CallScheduleController.save);
router.delete('/:id', administrators, auditLog('delete', 'call_schedule'), CallScheduleController.remove);

router.use(appErrors);

module.exports = router;
