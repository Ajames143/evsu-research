const BudgetService = require('../services/budgetService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');

const BudgetController = {
  listLines: handle(async (req, res) => {
    res.json({ data: await BudgetService.listLines(req.user, req.query) });
  }),

  createLine: handle(async (req, res) => {
    const { id, audit } = await BudgetService.createLine(req.body, req.user);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = audit;
    res.status(201).json({ message: 'Budget line created.', id });
  }),

  updateLine: handle(async (req, res) => {
    await BudgetService.updateLine(toId(req.params.id), req.body, req.user);
    res.locals.auditNewValues = req.body;
    res.json({ message: 'Budget line updated.' });
  }),

  deleteLine: handle(async (req, res) => {
    await BudgetService.deleteLine(toId(req.params.id), req.user);
    res.json({ message: 'Budget line deleted.' });
  }),

  listExpenditures: handle(async (req, res) => {
    res.json({ data: await BudgetService.listExpenditures(req.user, req.query) });
  }),

  createExpenditure: handle(async (req, res) => {
    const { id, audit } = await BudgetService.createExpenditure(req.body, req.user);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = audit;
    res.status(201).json({ message: 'Expenditure recorded.', id });
  }),

  decideExpenditure: handle(async (req, res) => {
    await BudgetService.decideExpenditure(toId(req.params.id), req.body, req.user);
    res.locals.auditNewValues = { decision: req.body.decision };
    res.json({ message: `Expenditure ${req.body.decision}.` });
  }),

  deleteExpenditure: handle(async (req, res) => {
    await BudgetService.deleteExpenditure(toId(req.params.id), req.user);
    res.json({ message: 'Expenditure deleted.' });
  }),

  analytics: handle(async (req, res) => {
    res.json(await BudgetService.analytics(req.user, req.query));
  }),

  filterOptions: handle(async (req, res) => {
    res.json(await BudgetService.filterOptions(req.user));
  }),

  exportExpenditures: handle(async (req, res) => {
    const { filename, body } = await BudgetService.exportExpenditures(req.user, req.query);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.type('text/csv; charset=utf-8').send(body);
  }),

  summary: handle(async (req, res) => {
    res.json(await BudgetService.summary(req.query.proposal_id, req.user));
  }),
};

module.exports = BudgetController;
