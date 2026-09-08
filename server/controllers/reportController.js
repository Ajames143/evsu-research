const ReportService = require('../services/reportService');
const { handle } = require('../core/http/handlers');

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

const ReportController = {
  stats: handle(async (req, res) => {
    res.json(await ReportService.stats(req.query));
  }),

  byDepartment: handle(async (req, res) => {
    res.json(await ReportService.byDepartment(req.query));
  }),

  byStage: handle(async (_req, res) => {
    res.json(await ReportService.byStage());
  }),

  monthlyTrend: handle(async (req, res) => {
    res.json(await ReportService.monthlyTrend(req.query));
  }),

  budgetDistribution: handle(async (_req, res) => {
    res.json(await ReportService.budgetDistribution());
  }),

  byYear: handle(async (_req, res) => {
    res.json(await ReportService.byYear());
  }),

  turnaround: handle(async (req, res) => {
    res.json(await ReportService.turnaround(req.query));
  }),

  exportExcel: handle(async (req, res) => {
    const workbook = await ReportService.exportWorkbook(req.query);

    res.setHeader('Content-Type', XLSX_MIME);
    res.setHeader('Content-Disposition', 'attachment; filename="proposals-report.xlsx"');
    await workbook.xlsx.write(res);
    res.end();
  }),

  reviewerLoad: handle(async (_req, res) => {
    res.json({ reviewers: await ReportService.reviewerLoad() });
  }),

  byCampus: handle(async (req, res) => {
    res.json(await ReportService.byCampus(req.query));
  }),

  byRank: handle(async (req, res) => {
    res.json(await ReportService.byRank(req.query));
  }),

  byCollege: handle(async (req, res) => {
    res.json(await ReportService.byCollege(req.query));
  }),

  byFundingSource: handle(async (_req, res) => {
    res.json(await ReportService.byFundingSource());
  }),

  publicationStats: handle(async (req, res) => {
    res.json(await ReportService.publicationStats(req.query));
  }),

  outcomesMonitoring: handle(async (_req, res) => {
    res.json(await ReportService.outcomesMonitoring());
  }),
};

module.exports = ReportController;
