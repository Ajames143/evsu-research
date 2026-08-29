const CallScheduleService = require('../services/callScheduleService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');
const { parseRow } = require('../domain/callSchedule');
const { logger } = require('../utils/logger');

const CallScheduleController = {
  openWindows: handle(async (req, res) => {
    const payload = await CallScheduleService.openWindows();
    // Whether a call is open changes with the clock and with every publish, and
    // a stale hit here closes the submission form for a window that is running.
    res.set('Cache-Control', 'no-store');
    res.json(payload);
  }),

  list: handle(async (req, res) => {
    res.json(await CallScheduleService.list(req.user, req.query));
  }),

  save: handle(async (req, res) => {
    const { saved, existing, deferred, audit } = await CallScheduleService.save(req.body);

    // One endpoint covers both halves of the upsert, so the audit action is
    // decided here rather than declared on the route.
    res.locals.auditAction    = audit.action;
    res.locals.auditEntityId  = audit.entityId;
    if (audit.oldValues) res.locals.auditOldValues = audit.oldValues;
    res.locals.auditNewValues = saved;

    res.json({ message: 'Schedule saved.', data: parseRow(saved) });

    // A future scheduled_send_at defers the announcement to the
    // scheduled-send cron (services/scheduledSendService.js) instead — this
    // save shouldn't also fire it right now.
    if (deferred) return;

    // After the response: faculty get told, but a slow fan-out never delays the
    // manager's save, and a notification failure never undoes it.
    CallScheduleService.announce(existing, saved).catch(err =>
      logger.error('Failed to announce call schedule', { id: saved.id, error: err.message })
    );
  }),

  remove: handle(async (req, res) => {
    res.locals.auditOldValues = await CallScheduleService.remove(toId(req.params.id));
    res.json({ message: 'Schedule removed.' });
  }),
};

module.exports = CallScheduleController;
