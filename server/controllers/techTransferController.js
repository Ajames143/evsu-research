const TechTransferService = require('../services/techTransferService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');

const TechTransferController = {
  list: handle(async (req, res) => {
    res.json(await TechTransferService.list(req.user, req.query));
  }),

  find: handle(async (req, res) => {
    res.json(await TechTransferService.find(toId(req.params.id), req.user));
  }),

  create: handle(async (req, res) => {
    const { id, audit } = await TechTransferService.create(req.body, req.user);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = audit;
    res.status(201).json({ message: 'Technology transfer record created.', id });
  }),

  update: handle(async (req, res) => {
    const { oldValues } = await TechTransferService.update(toId(req.params.id), req.body, req.user);
    res.locals.auditOldValues = oldValues;
    res.locals.auditNewValues = req.body;
    res.json({ message: 'Technology transfer record updated.' });
  }),

  remove: handle(async (req, res) => {
    await TechTransferService.remove(toId(req.params.id), req.user);
    res.json({ message: 'Technology transfer record deleted.' });
  }),
};

module.exports = TechTransferController;
