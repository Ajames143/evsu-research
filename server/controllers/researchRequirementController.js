const ResearchRequirementService = require('../services/researchRequirementService');
const ComplianceExemptionService = require('../services/complianceExemptionService');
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

  /**
   * The caller's own submit quota for a cycle year — what the submission form
   * checks before opening, so a blocked member is told up front rather than
   * after filling in the whole form.
   */
  quotaForMe: handle(async (req, res) => {
    if (!req.user.instructor_id) throw new BadRequestError('No linked faculty record.');
    const cycleYear = req.query.cycle_year ? parseInt(req.query.cycle_year, 10) : new Date().getFullYear();
    res.json(await ResearchRequirementService.submissionQuota(req.user.instructor_id, { cycleYear }));
  }),

  listExemptions: handle(async (req, res) => {
    res.json(await ComplianceExemptionService.list(req.query));
  }),

  createExemption: handle(async (req, res) => {
    const exemption = await ComplianceExemptionService.create(req.body, req.user);
    res.locals.auditNewValues = exemption;
    res.status(201).json(exemption);
  }),

  revokeExemption: handle(async (req, res) => {
    res.json(await ComplianceExemptionService.revoke(Number(req.params.id), req.user));
  }),

  complianceForMe: handle(async (req, res) => {
    if (!req.user.instructor_id) throw new BadRequestError('No linked faculty record.');
    res.json(await ResearchRequirementService.complianceForFaculty(req.user.instructor_id, req.query));
  }),
};

module.exports = ResearchRequirementController;
