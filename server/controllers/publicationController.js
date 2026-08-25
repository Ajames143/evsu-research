const PublicationService = require('../services/publicationService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');

const PublicationController = {
  list: handle(async (req, res) => {
    res.json(await PublicationService.list(req.user, req.query));
  }),

  create: handle(async (req, res) => {
    const { id, audit } = await PublicationService.create(req.body, req.user);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = audit;
    res.status(201).json({ message: 'Publication created.', id });
  }),

  update: handle(async (req, res) => {
    res.locals.auditNewValues = await PublicationService.update(toId(req.params.id), req.body, req.user);
    res.json({ message: 'Publication updated.' });
  }),

  remove: handle(async (req, res) => {
    await PublicationService.remove(toId(req.params.id), req.user);
    res.json({ message: 'Publication deleted.' });
  }),
};

module.exports = PublicationController;
