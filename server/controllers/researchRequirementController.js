const ResearchRequirementService = require('../services/researchRequirementService');
const { handle } = require('../core/http/handlers');
const { BadRequestError } = require('../core/AppError');

const ResearchRequirementController = {
  list: handle(async (_req, res) => {
    res.json(await ResearchRequirementService.list());
  }),

  upsertAll: handle(async (req, res) => {
    const applied = await ResearchRequirementService.upsertAll(req.body, req.user);
    res.locals.auditNewValues = applied;
    res.json({ message: 'Requirements updated.' });
  }),

  complianceDashboard: handle(async (req, res) => {
    res.json(await ResearchRequirementService.complianceDashboard(req.query));
  }),

  complianceForMe: handle(async (req, res) => {
    if (!req.user.instructor_id) throw new BadRequestError('No linked faculty record.');
    res.json(await ResearchRequirementService.complianceForFaculty(req.user.instructor_id, req.query));
  }),
};

module.exports = ResearchRequirementController;
