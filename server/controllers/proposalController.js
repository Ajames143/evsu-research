const ProposalService = require('../services/proposalService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');

const proposalId = (req) => toId(req.params.id);

const ProposalController = {
  list: handle(async (req, res) => {
    res.json(await ProposalService.list(req.user, req.query));
  }),

  listPresenters: handle(async (req, res) => {
    res.json(await ProposalService.listPresenters(req.user));
  }),

  listDocuments: handle(async (req, res) => {
    res.json(await ProposalService.listDocuments(req.user, req.query));
  }),

  find: handle(async (req, res) => {
    res.json(await ProposalService.find(proposalId(req), req.user));
  }),

  create: handle(async (req, res) => {
    const { id, message, audit } = await ProposalService.create(req.body, req.files, req.user);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = audit;
    res.status(201).json({ message, id });
  }),

  update: handle(async (req, res) => {
    const id = proposalId(req);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = await ProposalService.update(id, req.body, req.user);
    res.json({ message: 'Proposal updated.' });
  }),

  updateFlags: handle(async (req, res) => {
    const id = proposalId(req);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = await ProposalService.updateFlags(id, req.body, req.user);
    res.json({ message: 'Flags updated.' });
  }),

  submit: handle(async (req, res) => {
    const id = proposalId(req);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = await ProposalService.submit(id, req.user);
    res.json({ message: 'Proposal submitted for review.' });
  }),

  changeStage: handle(async (req, res) => {
    res.locals.auditNewValues = await ProposalService.changeStage(proposalId(req), req.body, req.user);
    res.json({ message: 'Status updated.' });
  }),

  remove: handle(async (req, res) => {
    await ProposalService.remove(proposalId(req));
    res.json({ message: 'Proposal deleted.' });
  }),
};

module.exports = ProposalController;
