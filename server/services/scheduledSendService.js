const cron = require('node-cron');
const CallScheduleService = require('./callScheduleService');
const { logger } = require('../utils/logger');

/**
 * Fires call_schedules rows whose scheduled_send_at has arrived (the
 * "Schedule Send" control in the Call for Proposals/Complete Papers editor,
 * client/src/pages/CallForProposals.jsx ScheduleModal).
 *
 * Runs every few minutes rather than once daily like reminderService.js — a
 * scheduled send is a specific minute a manager picked, not a daily digest.
 * sent_at on the row itself is the idempotency guard, so there's no separate
 * dedupe table to maintain here.
 */
const ScheduledSendService = {
  start() {
    cron.schedule(process.env.SCHEDULED_SEND_CRON || '*/5 * * * *', () => {
      CallScheduleService.sendDueScheduled().catch(err =>
        logger.error('Scheduled send job failed', { error: err.message })
      );
    });
  },
};

module.exports = ScheduledSendService;
