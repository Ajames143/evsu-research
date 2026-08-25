const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const ReminderController = require('../controllers/reminderController');

router.use(verifyToken, requireRole('admin'));

router.post('/run', ReminderController.run);

module.exports = router;
