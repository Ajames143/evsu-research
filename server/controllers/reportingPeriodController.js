const ReportingPeriodService = require('../services/reportingPeriodService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');

const ReportingPeriodController = {
  list: handle(async (req, res) => {
    res.json(await ReportingPeriodService.list(req.user, req.query));
  }),

  create: handle(async (req, res) => {
    const { id, audit } = await ReportingPeriodService.create(req.body, req.user);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = audit;
    res.status(201).json({ message: 'Reporting period created.', id });
  }),

  update: handle(async (req, res) => {
    const { oldValues, newValues } = await ReportingPeriodService.update(toId(req.params.id), req.body);
    res.locals.auditOldValues = oldValues;
    res.locals.auditNewValues = newValues;
    res.json({ message: 'Reporting period saved.' });
  }),

  remove: handle(async (req, res) => {
    await ReportingPeriodService.remove(toId(req.params.id));
    res.json({ message: 'Reporting period deleted.' });
  }),
};

module.exports = ReportingPeriodController;
