const authors = require('../repositories/authorRepository');
const { withTransaction } = require('../data/transaction');
const { BadRequestError, ForbiddenError, NotFoundError } = require('../core/AppError');
const { isManager } = require('../utils/scope');

/** A submission carries at most this many authors. */
const MAX_AUTHORS = 10;

const AUTHOR_ROLES = ['lead', 'co'];

/** The proposal owner, or a manager, may change the roster. */
async function assertMayEditRoster(proposalId, user) {
  const ownerUserId = await authors.findProposalOwnerUserId(proposalId);
  if (ownerUserId === null) throw new NotFoundError('Proposal not found');
  if (ownerUserId !== user.id && !isManager(user)) throw new ForbiddenError('Forbidden');
}

const AuthorService = {
  listForProposal(proposalId) {
    return authors.findByProposal(proposalId);
  },

  /**
   * Add a co-author. The lead is set at proposal creation; promote with update().
   *
   * The cap check and the insert run inside a transaction that locks the parent
   * proposal row, so two concurrent adds for the same proposal cannot both read
   * count = 9 and both insert, pushing the total past the cap.
   */
  async addCoAuthor(proposalId, { name, email, affiliation, instructor_id }, user) {
    await assertMayEditRoster(proposalId, user);

    return withTransaction(async (conn) => {
      await authors.lockProposal(proposalId, conn);

      const { cnt, maxOrder } = await authors.countAndLastOrder(proposalId, conn);
      if (cnt >= MAX_AUTHORS) throw new BadRequestError(`Maximum of ${MAX_AUTHORS} authors per proposal`);

      let instId = instructor_id || null;
      if (!instId) {
        const matched = (email ? await authors.findFacultyByEmail(email, conn) : null)
          || (name ? await authors.findFacultyByName(name, conn) : null);
        if (matched) instId = matched.id;
      }

      const id = await authors.insertCoAuthor({
        proposalId,
        instructorId: instId,
        name,
        email: email || null,
        affiliation: affiliation || null,
        sortOrder: maxOrder + 1,
        isExternal: instId ? 0 : 1,
      }, conn);

      return { id, name, email, author_role: 'co' };
    });
  },

  /**
   * Change an author's role and/or position. Promoting to 'lead' demotes the
   * current lead in the same transaction — a proposal always has exactly one.
   */
  async update(authorId, { author_role, sort_order }, user) {
    if (author_role !== undefined && !AUTHOR_ROLES.includes(author_role)) {
      throw new BadRequestError('author_role must be "lead" or "co"');
    }

    await withTransaction(async (conn) => {
      const author = await authors.findForUpdate(authorId, conn);
      if (!author) throw new NotFoundError('Author not found');

      const ownerUserId = await authors.findProposalOwnerUserId(author.proposal_id);
      if (ownerUserId !== user.id && !isManager(user)) throw new ForbiddenError('Forbidden');

      if (author_role === 'lead') {
        await authors.demoteOtherLeads(author.proposal_id, authorId, conn);
      }

      const sets = [];
      const params = [];
      if (author_role !== undefined) { sets.push('author_role=?'); params.push(author_role); }
      if (sort_order !== undefined)  { sets.push('sort_order=?');  params.push(sort_order); }
      if (sets.length) await authors.patch(authorId, sets, params, conn);
    });
  },

  /** Bulk reorder: the given ids take positions 0..n-1. */
  async reorder(proposalId, order, user) {
    if (!Array.isArray(order) || order.length === 0) {
      throw new BadRequestError('order must be a non-empty array of author ids');
    }
    await assertMayEditRoster(proposalId, user);

    await withTransaction(async (conn) => {
      for (let i = 0; i < order.length; i++) {
        await authors.setSortOrder(order[i], proposalId, i, conn);
      }
    });
  },

  async remove(authorId, user) {
    const author = await authors.findWithProposalOwner(authorId);
    if (!author) throw new NotFoundError('Not found');
    if (!isManager(user) && author.lead_user_id !== user.id) throw new ForbiddenError('Forbidden');
    if (author.author_role === 'lead') {
      throw new BadRequestError('Cannot remove the lead author — promote another author to lead first.');
    }

    await authors.remove(authorId);
  },

  MAX_AUTHORS,
};

module.exports = AuthorService;
