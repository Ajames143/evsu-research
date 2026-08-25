const OutcomeService = require('../services/outcomeService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');

const OutcomeController = {
  listIndicators: handle(async (req, res) => {
    res.json({ data: await OutcomeService.listIndicators(req.user, req.query) });
  }),

  createIndicator: handle(async (req, res) => {
    const { id, audit } = await OutcomeService.createIndicator(req.body, req.user);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = audit;
    res.status(201).json({ message: 'Indicator created.', id });
  }),

  updateIndicator: handle(async (req, res) => {
    await OutcomeService.updateIndicator(toId(req.params.id), req.body, req.user);
    res.locals.auditNewValues = req.body;
    res.json({ message: 'Indicator updated.' });
  }),

  deleteIndicator: handle(async (req, res) => {
    await OutcomeService.deleteIndicator(toId(req.params.id), req.user);
    res.json({ message: 'Indicator deleted.' });
  }),

  addReading: handle(async (req, res) => {
    const { id, audit } = await OutcomeService.addReading(toId(req.params.id), req.body, req.user);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = audit;
    res.status(201).json({ message: 'Reading recorded.', id });
  }),

  listMilestones: handle(async (req, res) => {
    res.json({ data: await OutcomeService.listMilestones(req.user, req.query) });
  }),

  createMilestone: handle(async (req, res) => {
    const { id, audit } = await OutcomeService.createMilestone(req.body, req.user);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = audit;
    res.status(201).json({ message: 'Milestone created.', id });
  }),

  updateMilestone: handle(async (req, res) => {
    await OutcomeService.updateMilestone(toId(req.params.id), req.body, req.user);
    res.locals.auditNewValues = req.body;
    res.json({ message: 'Milestone updated.' });
  }),

  deleteMilestone: handle(async (req, res) => {
    await OutcomeService.deleteMilestone(toId(req.params.id), req.user);
    res.json({ message: 'Milestone deleted.' });
  }),
};

module.exports = OutcomeController;
