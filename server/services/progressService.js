const progress = require('../repositories/progressRepository');
const proposals = require('../repositories/proposalRepository');
const NotificationService = require('./notificationService');
const { withTransaction } = require('../data/transaction');
const { parsePagination, buildMeta } = require('../core/pagination');
const { BadRequestError, ConflictError, ForbiddenError, NotFoundError } = require('../core/AppError');
const { toWhere } = require('../core/filters');
const { recordConditions } = require('../domain/proposalFilters');
const { PROGRESS_FILTERS } = require('../domain/progressFilters');
const { logger } = require('../utils/logger');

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
    const { conditions, params } = recordConditions(user, PROGRESS_FILTERS, query, {
      base: ['rp.deleted_at IS NULL'],
    });
    const where = toWhere(conditions);

    const [total, rows] = await Promise.all([
      progress.count(where, params),
      progress.findPage(where, params, pagination),
    ]);

    return { data: rows, meta: buildMeta(total, pagination) };
  },

  /**
   * Log a milestone. The insert and the proposal's rolled-up percentage share
   * one transaction so the two can never disagree. Both lead and co-authors
   * can submit updates, and admins are notified automatically.
   */
  async add({ proposal_id, milestone, percentage, remarks }, user) {
    const milestoneText = typeof milestone === 'string' ? milestone.trim() : '';
    if (!proposal_id || !milestoneText || percentage === undefined || percentage === '') {
      throw new BadRequestError('proposal_id, milestone, and percentage are required.');
    }

    const pct = typeof percentage === 'string' && /^\d+$/.test(percentage.trim())
      ? Number(percentage)
      : percentage;
    if (!Number.isInteger(pct) || pct < 0 || pct > 100) {
      throw new BadRequestError('Percentage must be a whole number from 0 to 100.');
    }

    const proposal = await proposals.findDetail(proposal_id);
    if (!proposal) throw new NotFoundError('Proposal not found.');

    if (user.role === 'admin' || user.role === 'coordinator' || user.role === 'staff') {
      throw new ForbiddenError('Administrators cannot log progress updates on proposals. Only research authors can log progress; administrators may request updates.');
    }

    if (user.role !== 'faculty') {
      throw new ForbiddenError('Only faculty research authors can log progress updates.');
    }

    const isLead = proposal.instructor_id === user.instructor_id;
    const authorship = isLead ? true : await proposals.findAuthorship(proposal_id, user.instructor_id, user.email);
    if (!isLead && !authorship) {
      throw new ForbiddenError('You can only add progress updates to proposals you are an author on.');
    }

    await withTransaction(async (conn) => {
      // Keep the history and the rolled-up percentage consistent when two
      // research authors submit updates at nearly the same time.
      const current = await proposals.findProgressStateForUpdate(proposal_id, conn);
      if (!current) throw new NotFoundError('Proposal not found.');

      const isCompleted = current.stage === 'completed' ||
        current.status === 'completed' ||
        current.submission_type === 'complete_paper' ||
        Number(current.progress_percent) >= 100;
      if (isCompleted) {
        throw new BadRequestError('This research is already complete. Progress updates are only for ongoing research.');
      }
      if (current.stage !== 'ongoing') {
        throw new ConflictError('Progress can only be logged after the proposal is marked as ongoing.');
      }

      const currentPct = Number(current.progress_percent) || 0;
      if (pct < currentPct) {
        throw new ConflictError(`Progress cannot decrease from ${currentPct}% to ${pct}%.`);
      }

      await progress.insert({
        proposalId: proposal_id,
        milestone: milestoneText,
        percentage: pct,
        remarks: typeof remarks === 'string' ? remarks.trim() || null : null,
      }, conn);
      await progress.raiseProposalProgress(proposal_id, pct, conn);

      if (pct === 100) {
        await proposals.applyStageChange(proposal_id, {
          status: 'completed',
          stage: 'completed',
          completedAt: new Date(),
        }, conn);
      }
    });

    if (pct === 100) {
      NotificationService.emitToMonitors('proposal_updated', {
        id: proposal_id, status: 'completed', stage: 'completed',
      });
    }

    const authorName = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.name || 'Author';
    if (typeof NotificationService.notifyAdminProgressUpdate === 'function') {
      NotificationService.notifyAdminProgressUpdate(proposal_id, {
        milestone: milestoneText,
        percentage: pct,
        remarks,
        authorName,
        proposalTitle: proposal.title,
        authorUserId: user.id,
      }).catch(err => {
        logger.error('Failed to notify admins of progress update', { proposal_id, error: err.message });
      });
    }
  },
};

module.exports = ProgressService;
