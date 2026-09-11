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

  attachDocument: handle(async (req, res) => {
    const file = await PublicationService.attachDocument(toId(req.params.id), req.file, req.user);
    res.locals.auditEntityId  = toId(req.params.id);
    res.locals.auditNewValues = file;
    res.status(201).json({ message: 'File uploaded.', ...file });
  }),

  removeDocument: handle(async (req, res) => {
    await PublicationService.removeDocument(toId(req.params.id), req.user);
    res.locals.auditEntityId = toId(req.params.id);
    res.json({ message: 'File removed.' });
  }),

  remove: handle(async (req, res) => {
    await PublicationService.remove(toId(req.params.id), req.user);
    res.json({ message: 'Publication deleted.' });
  }),
};

module.exports = PublicationController;
