const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');
const evaluations = require('../services/researchEvaluationService');

/**
 * The researcher's side of the M&E Officer's evaluations: reading them on the
 * research page and answering a follow-up. Who may do either is decided per
 * record in the service.
 */
const ResearchEvaluationController = {
  list: handle(async (req, res) => {
    res.json(await evaluations.listForProposal(toId(req.params.id), req.user));
  }),

  respond: handle(async (req, res) => {
    const result = await evaluations.respond(toId(req.params.id), toId(req.params.evaluationId), req.body, req.user);
    res.locals.auditNewValues = result;
    res.json(result);
  }),
};

module.exports = ResearchEvaluationController;
