const CommercializationService = require('../services/commercializationService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');

const CommercializationController = {
  list: handle(async (req, res) => {
    res.json(await CommercializationService.list(req.user, req.query));
  }),

  create: handle(async (req, res) => {
    const { id, audit } = await CommercializationService.create(req.body, req.user);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = audit;
    res.status(201).json({ message: 'Commercialization record created.', id });
  }),

  update: handle(async (req, res) => {
    const { oldValues } = await CommercializationService.update(toId(req.params.id), req.body, req.user);
    res.locals.auditOldValues = oldValues;
    res.locals.auditNewValues = req.body;
    res.json({ message: 'Commercialization record updated.' });
  }),

  remove: handle(async (req, res) => {
    await CommercializationService.remove(toId(req.params.id), req.user);
    res.json({ message: 'Commercialization record deleted.' });
  }),
};

module.exports = CommercializationController;
