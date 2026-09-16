const UpdateCycleService = require('../services/updateCycleService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');

const UpdateCycleController = {
  list: handle(async (req, res) => {
    res.json(await UpdateCycleService.list());
  }),

  create: handle(async (req, res) => {
    const { id, audit } = await UpdateCycleService.create(req.body, req.user);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = audit;
    res.status(201).json({ message: 'Update cycle opened.', id });
  }),

  update: handle(async (req, res) => {
    const { oldValues, newValues } = await UpdateCycleService.update(toId(req.params.id), req.body);
    res.locals.auditOldValues = oldValues;
    res.locals.auditNewValues = newValues;
    res.json({ message: 'Update cycle saved.' });
  }),

  close: handle(async (req, res) => {
    await UpdateCycleService.close(toId(req.params.id));
    res.json({ message: 'Update cycle closed.' });
  }),

  roster: handle(async (req, res) => {
    res.json(await UpdateCycleService.roster(toId(req.params.id), req.query));
  }),

  mine: handle(async (req, res) => {
    res.json(await UpdateCycleService.mine(req.user));
  }),

  confirm: handle(async (req, res) => {
    const id = toId(req.params.id);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = await UpdateCycleService.confirm(req.params.type, id, req.body, req.user);
    res.json({ message: 'Answer saved.' });
  }),

  submit: handle(async (req, res) => {
    const result = await UpdateCycleService.submit(req.body, req.user);
    res.locals.auditEntityId  = result.cycle_id;
    res.locals.auditNewValues = result;
    res.json({ message: 'Update submitted.' });
  }),
};

module.exports = UpdateCycleController;
