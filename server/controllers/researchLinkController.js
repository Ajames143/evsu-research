const ResearchLinkService = require('../services/researchLinkService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');

const ResearchLinkController = {
  get: handle(async (req, res) => {
    res.json(await ResearchLinkService.get(toId(req.params.id), req.user));
  }),

  lifecycle: handle(async (req, res) => {
    res.json(await ResearchLinkService.lifecycle(toId(req.params.id), req.user));
  }),

  setParent: handle(async (req, res) => {
    const { oldValues, newValues } = await ResearchLinkService.setParent(toId(req.params.id), req.body, req.user);
    res.locals.auditOldValues = oldValues;
    res.locals.auditNewValues = newValues;
    res.json({ message: newValues.parent_proposal_id ? 'Linked to the proposal.' : 'Proposal link removed.' });
  }),

  linkPublication: handle(async (req, res) => {
    res.locals.auditNewValues = await ResearchLinkService.linkPublication(
      toId(req.params.id), toId(req.params.publicationId), req.user);
    res.json({ message: 'Publication linked.' });
  }),

  unlinkPublication: handle(async (req, res) => {
    res.locals.auditNewValues = await ResearchLinkService.unlinkPublication(
      toId(req.params.id), toId(req.params.publicationId), req.user);
    res.json({ message: 'Publication unlinked.' });
  }),
};

module.exports = ResearchLinkController;
