const DashboardService = require('../services/dashboardService');
const { handle } = require('../core/http/handlers');

const DashboardController = {
  stats: handle(async (req, res) => {
    res.json(await DashboardService.stats(req.user, req.query));
  }),

  researchProgress: handle(async (req, res) => {
    res.json(await DashboardService.researchProgress(req.user));
  }),

  exportRecent: handle(async (req, res) => {
    const { filename, workbook } = await DashboardService.exportRecent(req.user);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    await workbook.xlsx.write(res);
    res.end();
  }),

  analytics: handle(async (req, res) => {
    res.json(await DashboardService.analytics(req.user, req.query));
  }),
};

module.exports = DashboardController;
