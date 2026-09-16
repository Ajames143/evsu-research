const MonitoringService = require('../services/monitoringService');
const MonitoringQueueService = require('../services/monitoringQueueService');
const MonitoringSettingsService = require('../services/monitoringSettingsService');
const { handle } = require('../core/http/handlers');

const MonitoringController = {
  list:         handle(async (req, res) => res.json(await MonitoringService.list(req.user, req.query))),
  summary:      handle(async (req, res) => res.json(await MonitoringService.summary(req.user, req.query))),
  queue:        handle(async (req, res) => res.json(await MonitoringQueueService.list(req.query))),
  queueSummary: handle(async (req, res) => res.json(await MonitoringQueueService.summary())),
  thresholds:   handle(async (req, res) => res.json({ data: await MonitoringSettingsService.describe() })),
  saveThresholds: handle(async (req, res) => {
    res.locals.auditNewValues = await MonitoringSettingsService.update(req.body, req.user.id);
    res.json({ message: 'Monitoring thresholds saved.' });
  }),
};

module.exports = MonitoringController;
