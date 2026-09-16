const OpportunityService = require('../services/opportunityService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');

const OpportunityController = {
  get: handle(async (req, res) => {
    res.json(await OpportunityService.get(toId(req.params.id), req.user));
  }),

  rate: handle(async (req, res) => {
    res.locals.auditNewValues = await OpportunityService.rate(toId(req.params.id), req.params.dimension, req.body, req.user);
    res.json({ message: 'Rating saved.' });
  }),

  suggest: handle(async (req, res) => {
    res.locals.auditNewValues = await OpportunityService.suggest(toId(req.params.id), req.params.dimension, req.body, req.user);
    res.json({ message: 'Suggestion saved.' });
  }),

  summary: handle(async (req, res) => {
    res.json(await OpportunityService.summary(req.user));
  }),
};

module.exports = OpportunityController;
