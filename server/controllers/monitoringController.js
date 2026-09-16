const MonitoringService = require('../services/monitoringService');
const MonitoringQueueService = require('../services/monitoringQueueService');
const { handle } = require('../core/http/handlers');

const MonitoringController = {
  list:         handle(async (req, res) => res.json(await MonitoringService.list(req.user, req.query))),
  summary:      handle(async (req, res) => res.json(await MonitoringService.summary(req.user, req.query))),
  queue:        handle(async (req, res) => res.json(await MonitoringQueueService.list(req.query))),
  queueSummary: handle(async (req, res) => res.json(await MonitoringQueueService.summary())),
};

module.exports = MonitoringController;
