const ClearanceService = require('../services/clearanceService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');
const { BadRequestError } = require('../core/AppError');

const ClearanceController = {
  listPeriods: handle(async (_req, res) => {
    res.json(await ClearanceService.listPeriods());
  }),

  createPeriod: handle(async (req, res) => {
    const period = await ClearanceService.createPeriod(req.body, req.user);
    res.locals.auditEntityId  = period.id;
    res.locals.auditNewValues = period;
    res.status(201).json({ message: 'Clearance period created.', period });
  }),

  updatePeriod: handle(async (req, res) => {
    const id = toId(req.params.id);
    const period = await ClearanceService.updatePeriod(id, req.body);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = period;
    res.json({ message: 'Clearance period updated.', period });
  }),

  roster: handle(async (req, res) => {
    res.json(await ClearanceService.roster(toId(req.params.id), req.query));
  }),

  run: handle(async (req, res) => {
    const id = toId(req.params.id);
    const result = await ClearanceService.run(id);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = result;
    res.json({ message: `Clearance run for ${result.recorded} faculty.`, ...result });
  }),

  override: handle(async (req, res) => {
    const id = toId(req.params.id);
    const facultyId = toId(req.params.facultyId, 'facultyId');
    const result = await ClearanceService.override(id, facultyId, req.body, req.user);

    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = result;
    res.json({ message: result.override_status ? 'Verdict overridden.' : 'Override lifted.', ...result });
  }),

  /** The caller's own clearance — the faculty-facing read. */
  forMe: handle(async (req, res) => {
    if (!req.user.instructor_id) throw new BadRequestError('No linked faculty record.');
    res.json(await ClearanceService.forFaculty(req.user.instructor_id, req.query));
  }),
};

module.exports = ClearanceController;
