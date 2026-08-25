const { handle } = require('../core/http/handlers');
const ReminderService = require('../services/reminderService');

const ReminderController = {
  /** Manually trigger the daily reminder job (ops/QA). */
  run: handle(async (req, res) => {
    await ReminderService.runDailyReminders();
    res.json({ message: 'Reminder job ran.' });
  }),
};

module.exports = ReminderController;
