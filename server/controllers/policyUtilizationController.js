const PolicyUtilizationService = require('../services/policyUtilizationService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');

const PolicyUtilizationController = {
  list: handle(async (req, res) => {
    res.json(await PolicyUtilizationService.list(toId(req.params.id), req.user));
  }),

  create: handle(async (req, res) => {
    const record = await PolicyUtilizationService.create(toId(req.params.id), req.body, req.user);
    res.locals.auditNewValues = record;
    res.status(201).json(record);
  }),

  update: handle(async (req, res) => {
    const { oldValues, newValues } = await PolicyUtilizationService.update(toId(req.params.id), req.body, req.user);
    res.locals.auditOldValues = oldValues;
    res.locals.auditNewValues = newValues;
    res.json(newValues);
  }),

  remove: handle(async (req, res) => {
    res.locals.auditOldValues = await PolicyUtilizationService.remove(toId(req.params.id), req.user);
    res.json({ message: 'Policy utilization record removed.' });
  }),
};

module.exports = PolicyUtilizationController;
