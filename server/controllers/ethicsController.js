const EthicsService = require('../services/ethicsService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');

const proposalId = (req) => toId(req.params.proposalId, 'proposalId');

const EthicsController = {
  listQueue: handle(async (req, res) => {
    res.json(await EthicsService.listQueue(req.query, req.user));
  }),

  committeeMembers: handle(async (_req, res) => {
    res.json(await EthicsService.committeeMembers());
  }),

  assignReviewers: handle(async (req, res) => {
    const id = proposalId(req);
    res.locals.auditEntityId = id;
    res.locals.auditNewValues = await EthicsService.assignReviewers(id, req.body, req.user);
    res.status(201).json({ message: 'Ethics Committee reviewers assigned.' });
  }),

  findForProposal: handle(async (req, res) => {
    res.json(await EthicsService.findForProposal(proposalId(req), req.user));
  }),

  submit: handle(async (req, res) => {
    const id = proposalId(req);
    const { created, protocol_number, status } = await EthicsService.submit(id, req.body, req.user);

    // Consumed by the auditLog middleware wrapping this route.
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = { protocol_number, status };

    res.status(created ? 201 : 200).json({ message: 'Ethics protocol submitted.' });
  }),

  recordDecision: handle(async (req, res) => {
    const id = proposalId(req);
    res.locals.auditNewValues = await EthicsService.recordDecision(id, req.body, req.user);
    res.json({ message: 'Ethics decision recorded.' });
  }),
};

module.exports = EthicsController;
