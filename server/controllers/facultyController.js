const FacultyService = require('../services/facultyService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');

const FacultyController = {
  list: handle(async (req, res) => {
    res.json(await FacultyService.list(req.query));
  }),

  listDepartments: handle(async (_req, res) => {
    res.json(await FacultyService.listDepartments());
  }),

  profile: handle(async (req, res) => {
    const result = await FacultyService.profile(toId(req.params.id));
    if (req.user.role === 'monitoring_viewer') {
      delete result.faculty.phone;
      delete result.faculty.employee_id;
    }
    res.json(result);
  }),

  create: handle(async (req, res) => {
    const id = await FacultyService.create(req.body);
    res.status(201).json({ message: 'Faculty member created.', id });
  }),

  update: handle(async (req, res) => {
    await FacultyService.update(toId(req.params.id), req.body);
    res.json({ message: 'Faculty member updated.' });
  }),
};

module.exports = FacultyController;
