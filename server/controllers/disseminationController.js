const DisseminationService = require('../services/disseminationService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');
const { pickUploaded, discardUploads } = require('../middleware/presentationUpload');

const DisseminationController = {
  list: handle(async (req, res) => {
    res.json(await DisseminationService.list(req.user, req.query));
  }),

  create: handle(async (req, res) => {
    const { id, audit } = await DisseminationService.create(req.body, req.user);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = audit;
    res.status(201).json({ message: 'Dissemination record created.', id });
  }),

  update: handle(async (req, res) => {
    await DisseminationService.update(toId(req.params.id), req.body, req.user);
    res.locals.auditNewValues = req.body;
    res.json({ message: 'Dissemination record updated.' });
  }),

  remove: handle(async (req, res) => {
    await DisseminationService.remove(toId(req.params.id), req.user);
    res.json({ message: 'Dissemination record deleted.' });
  }),

  /**
   * Multer has already written the files to disk by the time this runs, so a
   * request rejected afterwards has to clean up after itself. That is why this
   * one handler catches: the uploaded files are the controller's to discard.
   */
  attachDocuments: handle(async (req, res, next) => {
    try {
      const recordId = toId(req.params.id);
      const saved = await DisseminationService.attachDocuments(recordId, pickUploaded(req.files), req.user);

      res.locals.auditEntityId  = recordId;
      res.locals.auditNewValues = { documents: saved.map(d => d.doc_type) };
      res.status(201).json({ message: 'Documents uploaded.', documents: saved });
    } catch (err) {
      discardUploads(req.files);
      next(err);
    }
  }),

  removeDocument: handle(async (req, res) => {
    const recordId = toId(req.params.id);
    const docId    = toId(req.params.docId, 'document id', 'Invalid document id.');

    res.locals.auditEntityId  = recordId;
    res.locals.auditNewValues = { removed_document: await DisseminationService.removeDocument(recordId, docId, req.user) };
    res.json({ message: 'Document removed.' });
  }),
};

module.exports = DisseminationController;
