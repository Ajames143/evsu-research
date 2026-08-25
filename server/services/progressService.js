const progress = require('../repositories/progressRepository');
const { withTransaction } = require('../data/transaction');
const { parsePagination, buildMeta } = require('../core/pagination');
const { BadRequestError, ForbiddenError } = require('../core/AppError');
const { isScoped, scopedInstructorId } = require('../utils/scope');

/**
 * Progress updates against a proposal.
 */
const ProgressService = {
  async list(user, query) {
    const pagination = parsePagination(query);

    let where = '';
    const params = [];
    if (query.proposal_id) {
      if (isScoped(user)) {
        // Faculty may only view progress for a proposal they own, even when
        // filtering by a specific proposal_id.
        where = 'WHERE pu.proposal_id = ? AND rp.instructor_id = ?';
        params.push(query.proposal_id, scopedInstructorId(user));
      } else {
        where = 'WHERE pu.proposal_id = ?';
        params.push(query.proposal_id);
      }
    } else if (isScoped(user)) {
      where = 'WHERE rp.instructor_id = ?';
      params.push(scopedInstructorId(user));
    }

    const total = await progress.count(where, params);
    const rows  = await progress.findPage(where, params, pagination);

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
