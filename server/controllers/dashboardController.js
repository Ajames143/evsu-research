const DashboardService = require('../services/dashboardService');
const { handle } = require('../core/http/handlers');

const DashboardController = {
  stats: handle(async (req, res) => {
    res.json(await DashboardService.stats(req.user, req.query));
  }),

  analytics: handle(async (req, res) => {
    res.json(await DashboardService.analytics(req.query));
  }),
};

module.exports = DashboardController;
