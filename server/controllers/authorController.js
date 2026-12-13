const AuthorService = require('../services/authorService');
const { envelope } = require('../core/http/handlers');
const { sendSuccess } = require('../utils/response');
const { toId } = require('../core/ids');
const { BadRequestError } = require('../core/AppError');
const { validationResult } = require('express-validator');

/** Route params keep parseId's bare `{ error }` body on a malformed id. */
const proposalId = (req) => toId(req.params.proposalId, 'proposalId', { bare: true });
const authorId   = (req) => toId(req.params.id, 'id', { bare: true });

/** Surfaces the first express-validator failure, as the router always has. */
function assertValid(req) {
  const errors = validationResult(req);
  if (!errors.isEmpty()) throw new BadRequestError(errors.array()[0].msg);
}

const AuthorController = {
  listForProposal: envelope('Failed to fetch authors')(async (req, res) => {
    const rows = await AuthorService.listForProposal(proposalId(req), req.user);
    return sendSuccess(res, { authors: rows });
  }),

  addCoAuthor: envelope('Failed to add author')(async (req, res) => {
    assertValid(req);
    const author = await AuthorService.addCoAuthor(proposalId(req), req.body, req.user);
    return sendSuccess(res, author, { message: 'Author added', status: 201 });
  }),

  update: envelope('Failed to update author')(async (req, res) => {
    await AuthorService.update(authorId(req), req.body, req.user);
    return sendSuccess(res, {}, { message: 'Author updated' });
  }),

  reorder: envelope('Failed to reorder authors')(async (req, res) => {
    await AuthorService.reorder(proposalId(req), req.body.order, req.user);
    return sendSuccess(res, {}, { message: 'Order updated' });
  }),

  remove: envelope('Failed to remove author')(async (req, res) => {
    await AuthorService.remove(authorId(req), req.user);
    return sendSuccess(res, {}, { message: 'Author removed' });
  }),
};

module.exports = AuthorController;
