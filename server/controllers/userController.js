const UserService = require('../services/userService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');

const UserController = {
  list: handle(async (req, res) => {
    res.json(await UserService.list(req.query));
  }),

  create: handle(async (req, res) => {
    const { id, audit } = await UserService.create(req.body, req.user);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = audit;
    res.status(201).json({ message: 'User created.', id });
  }),

  update: handle(async (req, res) => {
    const { oldValues, newValues } = await UserService.update(toId(req.params.id), req.body, req.user);
    res.locals.auditOldValues = oldValues;
    res.locals.auditNewValues = newValues;
    res.json({ message: 'User updated.' });
  }),

  assignExternalReviewer: handle(async (req, res) => {
    const id = toId(req.params.id);
    const { audit } = await UserService.assignExternalReviewer(id, req.body, req.user);
    res.locals.auditEntityId = id;
    res.locals.auditNewValues = audit;
    res.status(201).json({ message: 'Reviewer tagged to selected papers.' });
  }),

  toggleActive: handle(async (req, res) => {
    await UserService.toggleActive(toId(req.params.id), req.user);
    res.json({ message: 'User status toggled.' });
  }),

  remove: handle(async (req, res) => {
    await UserService.remove(toId(req.params.id), req.user);
    res.json({ message: 'User deleted.' });
  }),
};

module.exports = UserController;
