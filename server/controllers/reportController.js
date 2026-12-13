const ReportService = require('../services/reportService');
const { handle } = require('../core/http/handlers');

const ReportController = {
  stats: handle(async (req, res) => {
    res.json(await ReportService.stats(req.user, req.query));
  }),

  byDepartment: handle(async (req, res) => {
    res.json(await ReportService.byDepartment(req.user, req.query));
  }),

  byStage: handle(async (req, res) => {
    res.json(await ReportService.byStage(req.user));
  }),

  monthlyTrend: handle(async (req, res) => {
    res.json(await ReportService.monthlyTrend(req.user, req.query));
  }),

  budgetDistribution: handle(async (req, res) => {
    res.json(await ReportService.budgetDistribution(req.user, req.query));
  }),

  byYear: handle(async (req, res) => {
    res.json(await ReportService.byYear(req.user));
  }),

  turnaround: handle(async (req, res) => {
    res.json(await ReportService.turnaround(req.user, req.query));
  }),

  reviewerLoad: handle(async (req, res) => {
    res.json({ reviewers: await ReportService.reviewerLoad() });
  }),

  byCampus: handle(async (req, res) => {
    res.json(await ReportService.byCampus(req.user, req.query));
  }),

  byRank: handle(async (req, res) => {
    res.json(await ReportService.byRank(req.user, req.query));
  }),

  byCollege: handle(async (req, res) => {
    res.json(await ReportService.byCollege(req.user, req.query));
  }),

  byFundingSource: handle(async (req, res) => {
    res.json(await ReportService.byFundingSource(req.user, req.query));
  }),

  publicationStats: handle(async (req, res) => {
    res.json(await ReportService.publicationStats(req.user, req.query));
  }),

  outcomesMonitoring: handle(async (req, res) => {
    res.json(await ReportService.outcomesMonitoring(req.user));
  }),
};

module.exports = ReportController;
