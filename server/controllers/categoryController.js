const CategoryService = require('../services/categoryService');
const { envelope } = require('../core/http/handlers');
const { sendSuccess } = require('../utils/response');
const { toId } = require('../core/ids');

/**
 * HTTP boundary for categories: read the request, call the use case, shape the
 * response. No SQL, no business rules.
 */
const CategoryController = {
  list: envelope('Failed to fetch categories')(async (req, res) => {
    const rows = await CategoryService.list(req.user, req.query);
    return sendSuccess(res, { categories: rows });
  }),

  create: envelope('Failed to create category')(async (req, res) => {
    const category = await CategoryService.create(req.body);
    return sendSuccess(res, category, { message: 'Category created', status: 201 });
  }),

  update: envelope('Failed to update category')(async (req, res) => {
    await CategoryService.update(req.params.id, req.body);
    return sendSuccess(res, {}, { message: 'Category updated' });
  }),

  retire: envelope('Failed to retire category')(async (req, res) => {
    await CategoryService.retire(toId(req.params.id, 'id', 'Invalid category id'));
    return sendSuccess(res, {}, { message: 'Category retired' });
  }),

  listForProposal: envelope('Failed to fetch proposal categories')(async (req, res) => {
    const rows = await CategoryService.listForProposal(req.params.proposalId);
    return sendSuccess(res, { categories: rows });
  }),

  setForProposal: envelope('Failed to update proposal categories')(async (req, res) => {
    const proposalId = toId(req.params.proposalId, 'id', 'Invalid proposal id');
    await CategoryService.setForProposal(proposalId, req.body.category_ids ?? [], req.user);
    return sendSuccess(res, {}, { message: 'Categories updated' });
  }),
};

module.exports = CategoryController;
