const progress = require('../repositories/progressRepository');
const { withTransaction } = require('../data/transaction');
const { parsePagination, buildMeta } = require('../core/pagination');
const { BadRequestError, ForbiddenError } = require('../core/AppError');
const { toWhere } = require('../core/filters');
const { recordConditions } = require('../domain/proposalFilters');
const { PROGRESS_FILTERS } = require('../domain/progressFilters');

/**
 * Progress updates against a proposal.
 */
const ProgressService = {
  /**
   * Updates matching domain/progressFilters. Faculty stay scoped to their own
   * proposals whatever is asked for, including a specific proposal_id.
   */
  async list(user, query) {
    const pagination = parsePagination(query);
    const { conditions, params } = recordConditions(user, PROGRESS_FILTERS, query);
    const where = toWhere(conditions);

    const [total, rows] = await Promise.all([
      progress.count(where, params),
      progress.findPage(where, params, pagination),
    ]);

    return { data: rows, meta: buildMeta(total, pagination) };
  },

  /**
   * Log a milestone. The insert and the proposal's rolled-up percentage share
   * one transaction so the two can never disagree.
   */
  async add({ proposal_id, milestone, percentage, remarks }, user) {
    if (!proposal_id || !milestone || percentage === undefined) {
      throw new BadRequestError('proposal_id, milestone, and percentage are required.');
    }

    if (user.role === 'faculty') {
      const owned = await progress.findOwnedProposal(proposal_id, user.instructor_id);
      if (!owned) throw new ForbiddenError('You can only add progress updates to your own proposals.');
    }

    const pct = Math.min(100, Math.max(0, parseInt(percentage, 10)));

    await withTransaction(async (conn) => {
      await progress.insert({ proposalId: proposal_id, milestone, percentage: pct, remarks: remarks || null }, conn);
      await progress.raiseProposalProgress(proposal_id, pct, conn);
    });
  },
};

module.exports = ProgressService;
