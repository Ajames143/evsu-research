const RubricService = require('../services/rubricService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');

const RubricController = {
  list: handle(async (req, res) => {
    res.json({ rubrics: await RubricService.list(req.user, req.query) });
  }),

  create: handle(async (req, res) => {
    const { id, version } = await RubricService.createDraft(req.body, req.user);
    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = {
      name: req.body.name, submission_type: req.body.submission_type, version,
    };
    res.status(201).json({ id, version, message: 'Draft rubric created.' });
  }),

  update: handle(async (req, res) => {
    const id = toId(req.params.id);
    const { oldValues } = await RubricService.update(id, req.body);

    res.locals.auditEntityId  = id;
    res.locals.auditOldValues = oldValues;
    res.locals.auditNewValues = { name: req.body.name, criteria_count: req.body.criteria.length };
    res.json({ message: 'Rubric updated.' });
  }),

  clone: handle(async (req, res) => {
    const sourceId = toId(req.params.id);
    const { id, version } = await RubricService.clone(sourceId, req.body, req.user);

    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = { cloned_from: sourceId, version };
    res.status(201).json({ id, version, message: `Cloned to version ${version}.` });
  }),

  activate: handle(async (req, res) => {
    const id = toId(req.params.id);
    const { submission_type } = await RubricService.activate(id);

    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = { is_active: 1, submission_type };
    res.json({ message: 'Rubric activated.' });
  }),

  deactivate: handle(async (req, res) => {
    const id = toId(req.params.id);
    await RubricService.deactivate(id);

    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = { is_active: 0 };
    res.json({ message: 'Rubric deactivated.' });
  }),
};

module.exports = RubricController;
