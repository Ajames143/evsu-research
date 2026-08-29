const FormOptionService = require('../services/formOptionService');
const { envelope } = require('../core/http/handlers');
const { sendSuccess } = require('../utils/response');
const { toLooseId } = require('../core/ids');

const optionId = (req) => toLooseId(req.params.id, 'Invalid option id.');

const FormOptionController = {
  list: envelope('Failed to load form options')(async (req, res) => {
    const lists = await FormOptionService.list(req.user, req.query);
    return sendSuccess(res, { lists });
  }),

  create: envelope('Failed to add option')(async (req, res) => {
    const option = await FormOptionService.create(req.body);
    res.locals.auditEntityId  = option.id;
    res.locals.auditNewValues = {
      list_key: option.list_key, code: option.code, label: option.label,
      parent_id: option.parent_id, sort_order: option.sort_order,
    };
    return sendSuccess(res, option, { message: 'Option added.', status: 201 });
  }),

  update: envelope('Failed to update option')(async (req, res) => {
    const id = optionId(req);
    const { oldValues, newValues } = await FormOptionService.update(id, req.body);

    res.locals.auditEntityId  = id;
    res.locals.auditOldValues = oldValues;
    res.locals.auditNewValues = newValues;
    return sendSuccess(res, { id }, { message: 'Option updated.' });
  }),

  deactivate: envelope('Failed to deactivate option')(async (req, res) => {
    const id = optionId(req);
    res.locals.auditEntityId  = id;
    res.locals.auditOldValues = await FormOptionService.deactivate(id);
    return sendSuccess(res, { id }, { message: 'Option deactivated.' });
  }),

  remove: envelope('Failed to delete option')(async (req, res) => {
    const id = optionId(req);
    res.locals.auditEntityId  = id;
    res.locals.auditOldValues = await FormOptionService.permanentlyDelete(id);
    return sendSuccess(res, { id }, { message: 'Option permanently deleted.' });
  }),
};

module.exports = FormOptionController;
