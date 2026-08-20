const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');

router.use(verifyToken, requireRole('admin'));

// POST /api/reminders/run — manually trigger the daily reminder job (ops/QA)
router.post('/run', async (req, res, next) => {
  try {
    await require('../services/reminderService').runDailyReminders();
    res.json({ message: 'Reminder job ran.' });
  } catch (err) { next(err); }
});

module.exports = router;
