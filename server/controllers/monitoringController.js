const MonitoringService = require('../services/monitoringService');
const { handle } = require('../core/http/handlers');

const MonitoringController = {
  list:    handle(async (req, res) => res.json(await MonitoringService.list(req.query))),
  summary: handle(async (req, res) => res.json(await MonitoringService.summary(req.query))),
};

module.exports = MonitoringController;
