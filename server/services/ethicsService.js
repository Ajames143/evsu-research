const ethics = require('../repositories/ethicsRepository');
const NotificationService = require('./notificationService');
const { parsePagination, buildMeta } = require('../core/pagination');
const { AppError, BadRequestError, ForbiddenError, NotFoundError } = require('../core/AppError');
const { isManager, orgScopeSql } = require('../utils/scope');
const OrgScopeService = require('./orgScopeService');
const { withTransaction } = require('../data/transaction');

/** Decisions a reviewer may record against a protocol. */
const VALID_DECISIONS = ['approved', 'revision_required', 'rejected'];

const STATUS_LABELS = {
  approved:          'Approved',
  revision_required: 'Revision Required',
  rejected:          'Not Approved',
};

/** Notification titles read badly past ~50 characters. */
function truncateTitle(title) {
  return title.length > 50 ? `${title.substring(0, 50)}…` : title;
}

const isEthicsReviewer = (user) => user?.role === 'ethics_reviewer';

const EthicsService = {
  /** The full ethics queue, including proposals with no protocol yet. */
  async listQueue(query, user) {
    const pagination = parsePagination(query);

    if (isEthicsReviewer(user)) {
      const total = await ethics.countAssignedQueue(user.id);
      const rows = await ethics.findAssignedQueuePage(user.id, pagination);
      return { data: rows, meta: buildMeta(total, pagination) };
    }

    let where = 'WHERE rp.deleted_at IS NULL';
    const params = [];
    if (query.status) {
      where += " AND COALESCE(per.status, 'not_submitted') = ?";
      params.push(query.status);
    }
    const scope = orgScopeSql(user, 'rp.instructor_id');
    where += ` AND ${scope.sql}`;
    params.push(...scope.params);

    const total = await ethics.countQueue(where, params);
    const rows  = await ethics.findQueuePage(where, params, pagination);

    return { data: rows, meta: buildMeta(total, pagination) };
  },

  async committeeMembers() {
    return { data: await ethics.findCommitteeMembers() };
  },

  async assignReviewers(proposalId, { reviewer_ids: reviewerIds, due_date: dueDate }, user) {
    if (!Array.isArray(reviewerIds) || reviewerIds.length === 0) {
      throw new BadRequestError('Select at least one Ethics Committee reviewer.');
    }
    const proposal = await ethics.findProposalWithProponent(proposalId);
    if (!proposal) throw new NotFoundError('Proposal not found.');
    await OrgScopeService.assertCovers(user, proposal.instructor_id);
    const status = await ethics.findStatus(proposalId);
    if (status !== 'pending') {
      throw new AppError('Only a pending ethics protocol can be assigned.', 409);
    }
    if (dueDate && !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
      throw new BadRequestError('Invalid ethics review due date.');
    }

    const members = await ethics.findCommitteeMembers();
    const allowed = new Set(members.map(member => Number(member.id)));
    const ids = [...new Set(reviewerIds.map(Number).filter(Number.isInteger))];
    if (!ids.length || ids.some(id => !allowed.has(id))) {
      throw new BadRequestError('One or more selected reviewers are not active Ethics Committee members.');
    }

    await withTransaction(async (conn) => {
      for (const reviewerId of ids) {
        await ethics.assignReviewer({ proposalId, reviewerId, dueDate, assignedBy: user.id }, conn);
      }
    });

    await NotificationService.notifyBulk(ids, {
      title: 'Ethics Review Assignment',
      message: `You have been assigned an ethics protocol for "${truncateTitle(proposal.title)}".`,
      icon: 'fa-scale-balanced',
      link: '/ethics',
      category: 'proposal_updates',
    });

    return { reviewer_ids: ids, due_date: dueDate || null };
  },

  /** One proposal's ethics record — the owner's, or any reviewer's, to read. */
  async findForProposal(proposalId, user) {
    const proposal = await ethics.findProposalOwner(proposalId);
    if (!proposal) throw new NotFoundError('Proposal not found.');

    const isOwner = proposal.instructor_id === user.instructor_id;
    const assigned = isEthicsReviewer(user) && await ethics.findOwnAssignment(proposalId, user.id);
    if (!isOwner && !isManager(user) && !assigned) throw new ForbiddenError('Access denied.');
    if (isManager(user)) await OrgScopeService.assertCovers(user, proposal.instructor_id);

    return await ethics.findByProposal(proposalId)
        || { proposal_id: proposalId, status: 'not_submitted' };
  },

  /**
   * Submit or resubmit a protocol. Returns whether this created the record, so
   * the caller can answer 201 on a first submission and 200 on a resubmission.
   */
  async submit(proposalId, { protocol_number }, user) {
    const proposal = await ethics.findProposalWithProponent(proposalId);
    if (!proposal) throw new NotFoundError('Proposal not found.');

    if (user.role === 'faculty' && proposal.instructor_id !== user.instructor_id) {
      throw new ForbiddenError('You can only submit an ethics protocol for your own proposal.');
    }
    if (isManager(user)) await OrgScopeService.assertCovers(user, proposal.instructor_id);

    const existing = await ethics.existsForProposal(proposalId);
    await ethics.upsertSubmission(proposalId, protocol_number || null);

    const reviewers = await ethics.findReviewerUserIds();
    await NotificationService.notifyBulk(reviewers.map(r => r.id), {
      title:   'Ethics Review Submitted',
      message: `${proposal.first_name} ${proposal.last_name} submitted an ethics protocol for "${truncateTitle(proposal.title)}".`,
      icon:     'fa-shield-alt',
      link:     `/research/${proposalId}`,
      category: 'proposal_updates',
    });

    return { created: !existing, protocol_number, status: 'pending' };
  },

  /** Record a reviewer's decision and tell the proponent. */
  async recordDecision(proposalId, { status, remarks }, user) {
    if (!VALID_DECISIONS.includes(status)) throw new BadRequestError('Invalid status.');

    const target = await ethics.findDecisionTarget(proposalId);
    if (!target) throw new NotFoundError('No ethics protocol has been submitted for this proposal.');

    if (isManager(user)) await OrgScopeService.assertCovers(user, target.instructor_id);

    // Only a pending protocol may receive a decision — block silent overwrites.
    const currentStatus = await ethics.findStatus(proposalId);
    if (currentStatus !== 'pending') {
      throw new AppError(
        `This protocol has already been decided ("${currentStatus}"). Resubmit the protocol to allow a new decision.`,
        409
      );
    }

    if (isEthicsReviewer(user)) {
      const assignment = await ethics.findOwnAssignment(proposalId, user.id);
      if (!assignment || assignment.status !== 'pending') {
        throw new ForbiddenError('This protocol is not assigned to you.');
      }
    }

    await withTransaction(async (conn) => {
      await ethics.recordDecisionWithHistory(
        proposalId,
        { status, remarks: remarks || null, reviewerId: user.id },
        conn
      );
      await ethics.markAssignmentsDecided(proposalId, conn);
    });

    await NotificationService.notify({
      userId:   target.user_id,
      title:    'Ethics Review Decision',
      message:  `Your ethics protocol for "${target.title}" was marked ${STATUS_LABELS[status]}.`,
      icon:     'fa-shield-alt',
      link:     `/research/${proposalId}`,
      category: 'proposal_updates',
    });

    return { status, remarks };
  },

  VALID_DECISIONS,
};

module.exports = EthicsService;
