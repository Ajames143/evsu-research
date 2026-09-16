const ReportService = require('../services/reportService');
const { handle } = require('../core/http/handlers');

const ReportController = {
  stats: handle(async (req, res) => {
    res.json(await ReportService.stats(req.user, req.query));
  }),

  byDepartment: handle(async (req, res) => {
    res.json(await ReportService.byDepartment(req.user, req.query));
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
    res.json(await ReportService.turnaround(req.user, req.query));
  }),

  reviewerLoad: handle(async (_req, res) => {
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
