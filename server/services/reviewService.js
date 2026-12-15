const reviews = require('../repositories/reviewRepository');
const proposals = require('../repositories/proposalRepository');
const NotificationService = require('./notificationService');
const { withTransaction } = require('../data/transaction');
const { AppError, BadRequestError, ForbiddenError, NotFoundError } = require('../core/AppError');
const { STAGE_STATUS, resolveTarget, canTransition } = require('../constants/workflow');
const { parsePagination, buildMeta } = require('../core/pagination');
const { orgScopeSql } = require('../utils/scope');
const OrgScopeService = require('./orgScopeService');
const {
  reviewSettings, activeRubric, weightedTotal, bandedRecommendation,
  currentRound, panelSummary, eligibleReviewers,
} = require('../utils/reviewPanel');
const { TRACK_LABELS, TRACK_BY_STAGE } = require('../constants/panelTracks');

/** The two stages at which a panel actually sits. */
const REVIEW_STAGES = ['research_hearing', 'in_house_review'];
/** A hearing marked completed is still decided on the panel of its own stage. */
const AWAITING_OUTCOME = [...REVIEW_STAGES, 'review_completed'];

const DECISIONS = ['approve', 'revise', 'defer', 'reject'];
const ASSIGNMENT_STATUSES = ['pending', 'declined', 'submitted'];

const DECISION_MESSAGES = {
  approve: 'Proposal approved!',
  revise:  'Revision requested.',
  defer:   'Proposal deferred.',
  reject:  'Recorded as Not Approved.',
};

/** The chair decides; everyone else's authority comes from an assignment. */
const isChair = (user) => user?.role === 'admin' || user?.role === 'coordinator';

/** The stage a panel sits at for this proposal — its own, or the one it is headed for. */
const panelStageOf = (proposal) => (REVIEW_STAGES.includes(proposal.stage)
  ? proposal.stage
  : resolveTarget('start_review', proposal.submission_type));

/** Loads a proposal or refuses the request. */
async function requireProposal(proposalId, conn) {
  const proposal = await reviews.findProposal(proposalId, conn);
  if (!proposal) throw new NotFoundError('Proposal not found.');
  return proposal;
}

/** Loads an assignment that must belong to this reviewer. */
async function requireOwnAssignment(assignmentId, user, load = reviews.findAssignment.bind(reviews)) {
  const assignment = await load(assignmentId);
  if (!assignment) throw new NotFoundError('Assignment not found.');
  // Ownership, not role: this is the reviewer's own sheet.
  if (assignment.reviewer_id !== user.id) {
    throw new ForbiddenError('That assignment belongs to another reviewer.');
  }
  return assignment;
}

const UNDER_REVIEW_STAGES = "rp.stage IN ('research_hearing', 'in_house_review', 'review_completed', 'deferred')";
const IS_PROPOSAL = "COALESCE(rp.submission_type, 'proposal') = 'proposal'";
// A complete paper saved but never submitted here: ORME may accept it directly.
const SAVED_PAPER = "(rp.stage = 'draft' AND rp.submission_type = 'complete_paper')";

// A seat is still open while its submission sits at that review step, or has
// finished it and awaits ORME's outcome. Once ORME decides, the seat is over.
const SEAT_OPEN_SQL = "rp.stage IN (a.stage, 'review_completed')";
const seatOpen = row => [row.stage, 'review_completed'].includes(row.proposal_stage);

const ReviewService = {
  /** The chair's pending queue, across both review tracks. */
  async queue(query, user) {
    const scope = orgScopeSql(user, 'rp.instructor_id');
    const pagination = parsePagination(query, { defaultPerPage: 25, maxPerPage: 100 });

    const filter = query.filter || 'all';
    let stageWhere = `(rp.stage IN ('submitted','research_hearing','in_house_review', 'review_completed', 'deferred') OR ${SAVED_PAPER})`;
    if (filter === 'submitted')    stageWhere = "rp.stage = 'submitted'";
    if (filter === 'under_review') stageWhere = "rp.stage IN ('research_hearing', 'in_house_review', 'review_completed', 'deferred')";
    // The review step of each track, named as on the stage stepper and the
    // Research Lifecycle: a proposal's Proposal Hearing, a paper's In-House Review.
    if (filter === 'hearing')  stageWhere = `${UNDER_REVIEW_STAGES} AND ${IS_PROPOSAL}`;
    if (filter === 'in_house') stageWhere = `${UNDER_REVIEW_STAGES} AND NOT ${IS_PROPOSAL}`;
    if (filter === 'saved')    stageWhere = SAVED_PAPER;
    // An accepted paper (stage completed) is never in these stages, so it is
    // never queued. A paper presented or published elsewhere stays until ORME
    // accepts it.

    const [total, proposals, counts, settings] = await Promise.all([
      reviews.countQueue(stageWhere, scope),
      reviews.findQueue(stageWhere, pagination, scope),
      reviews.queueCounts(scope),
      reviewSettings(),
    ]);

    return {
      data: proposals,
      meta: buildMeta(total, pagination),
      counts,
      min_reviewers: settings.minReviewers,
    };
  },

  /** The reviewer pool for a proposal, conflicts flagged. */
  async eligibleReviewers(rawProposalId) {
    const proposalId = parseInt(rawProposalId, 10);
    if (!Number.isInteger(proposalId)) throw new BadRequestError('proposal_id is required.');

    // The stage is resolved first: membership is checked against its track,
    // which the submission type fixes long before the chair opens this list.
    const proposal = await requireProposal(proposalId);
    const stage = panelStageOf(proposal);

    const pool = await eligibleReviewers(proposalId, stage);
    if (pool === null) throw new NotFoundError('Proposal not found.');

    const round = await currentRound(proposalId, stage);

    // Anyone already on this round's panel is not offered again.
    const existing = await reviews.findRoundReviewerIds(proposalId, stage, round);
    const assigned = new Set(existing.map(e => e.reviewer_id));

    const track = TRACK_BY_STAGE[stage] || null;
    return {
      stage,
      track,
      track_label: track ? TRACK_LABELS[track] : null,
      cluster: proposal.research_cluster || null,
      round,
      reviewers: pool.map(r => ({ ...r, already_assigned: assigned.has(r.id) })),
    };
  },

  /** Seat a panel for the proposal's current review stage. */
  async seatPanel(proposalId, { reviewer_ids: reviewerIds, due_date: dueDate }, user) {
    if (!Array.isArray(reviewerIds) || reviewerIds.length === 0) {
      throw new BadRequestError('Select at least one reviewer.');
    }

    const proposal = await requireProposal(proposalId);
    if (!REVIEW_STAGES.includes(proposal.stage)) {
      throw new AppError(
        `A panel can only be seated once the review has started — this submission is at "${proposal.stage}".`,
        409
      );
    }

    // The one conflict the system can prove is a hard block, not a warning.
    const pool = await eligibleReviewers(proposalId, proposal.stage);
    const byId = new Map(pool.map(r => [r.id, r]));
    const trackLabel = TRACK_LABELS[TRACK_BY_STAGE[proposal.stage]] || 'this';
    for (const rid of reviewerIds) {
      const candidate = byId.get(Number(rid));
      if (!candidate) throw new BadRequestError(`User ${rid} is not eligible to review.`);
      if (candidate.conflict) {
        throw new AppError(
          `${candidate.name} cannot review this submission — ${candidate.conflict_reason.toLowerCase()}.`,
          409
        );
      }
      // Cluster mismatch is only surfaced; the track a reviewer is cleared for
      // is not negotiable.
      if (!candidate.track_eligible) {
        throw new AppError(
          `${candidate.name} is not on the ${trackLabel} panel. Add that track to their panel membership in User Management first.`,
          409
        );
      }
    }

    const round = await currentRound(proposalId, proposal.stage);

    await withTransaction(async (conn) => {
      for (const rid of reviewerIds) {
        await reviews.seatReviewer({
          proposalId,
          reviewerId: Number(rid),
          stage: proposal.stage,
          round,
          dueDate: dueDate || null,
          assignedBy: user.id,
        }, conn);
      }
    });

    for (const rid of reviewerIds) {
      await NotificationService.notify({
        userId:   Number(rid),
        title:    'Review assignment',
        message:  `You have been assigned to review "${proposal.title}".`,
        icon:     'fa-clipboard-check',
        link:     '/reviews?tab=mine',
        category: 'proposal_updates',
      });
    }

    const panel = await panelSummary(proposalId, proposal.stage, round, { includeIdentities: true });
    return {
      panel,
      audit: { stage: proposal.stage, round, reviewer_ids: reviewerIds, due_date: dueDate || null },
    };
  },

  /** Unseat a reviewer who has not scored yet. */
  async unseatReviewer(assignmentId) {
    const assignment = await reviews.findAssignmentStatus(assignmentId);
    if (!assignment) throw new NotFoundError('Assignment not found.');
    if (assignment.status === 'submitted') {
      throw new AppError('That reviewer has already submitted a score sheet. It cannot be withdrawn.', 409);
    }

    // Conditional delete: only removes the row when status is still not
    // 'submitted'.  Zero changes means submitScoreSheet won beat us to it
    // between the status-check above and this delete (TOCTOU race).
    const result = await reviews.removeAssignment(assignmentId);
    if (result.changes === 0) {
      throw new AppError('That reviewer submitted their score sheet just now. It cannot be withdrawn.', 409);
    }

    return assignment.proposal_id;
  },

  /**
   * The panel roster and aggregate.
   *
   * Reviewer identities are for the chair only; a proponent sees the shape of
   * the panel and, once decided, the scores — never who gave them.
   */
  async panel(proposalId, user) {
    const proposal = await requireProposal(proposalId);

    const chair   = isChair(user);
    const isOwner = user.id === proposal.owner_user_id;
    const ownAssignment = await reviews.findOwnAssignment(proposalId, user.id);
    if (!chair && !isOwner && !ownAssignment) {
      throw new ForbiddenError('You do not have access to this panel.');
    }

    const stage = panelStageOf(proposal);
    const round = await currentRound(proposalId, stage);
    const panel = await panelSummary(proposalId, stage, round, { includeIdentities: chair });

    const settings = await reviewSettings();
    return {
      ...panel,
      min_reviewers: settings.minReviewers,
      quorum_met: panel.submitted_count >= settings.minReviewers,
    };
  },

  /** The caller's own review queue. */
  async myAssignments(user, query) {
    const pagination = parsePagination(query, { defaultPerPage: 25, maxPerPage: 100 });

    const conds  = ['a.reviewer_id = ?', 'rp.deleted_at IS NULL'];
    const params = [user.id];

    if (query.status) {
      if (!ASSIGNMENT_STATUSES.includes(query.status)) throw new BadRequestError('Invalid status.');
      conds.push('a.status = ?');
      params.push(query.status);
      // Pending means a hearing or review still to come, not one already decided.
      if (query.status === 'pending') conds.push(SEAT_OPEN_SQL);
    }

    const [total, rows] = await Promise.all([
      reviews.countMyAssignments(conds, params),
      reviews.findMyAssignments(conds, params, pagination),
    ]);

    return {
      data: rows.map(r => {
        // A pending seat whose submission ORME already decided reads Concluded.
        const concluded = r.status === 'pending' && !seatOpen(r);
        return {
        ...r,
        status: concluded ? 'concluded' : r.status,
        overdue: !concluded && r.status === 'pending' && r.days_past_due !== null && r.days_past_due > 0,
        total_score: r.total_score === null ? null : Number(r.total_score),
        };
      }),
      meta: buildMeta(total, pagination),
    };
  },

  /** Everything the score sheet needs to render. */
  async scoreSheet(assignmentId, user) {
    const assignment = await requireOwnAssignment(
      assignmentId, user, reviews.findAssignmentWithProposal.bind(reviews)
    );

    const proposal = await reviews.findProposal(assignment.proposal_id);
    const [settings, rubric, documents] = await Promise.all([
      reviewSettings(),
      activeRubric(assignment.submission_type),
      reviews.findProposalDocuments(assignment.proposal_id),
    ]);

    // Under blind review the proponent's identity is withheld from the sheet.
    const visibleProposal = {
      id: proposal.id,
      title: proposal.title,
      submission_type: proposal.submission_type,
      stage: proposal.stage,
      ...(settings.blind ? {} : { owner_name: proposal.owner_name, department: proposal.department }),
    };

    // A previously submitted sheet is returned read-only so a reviewer can see
    // what they filed.
    let scores = [];
    if (assignment.status === 'submitted') {
      const rows = await reviews.findScoresForAssignment(assignmentId);
      scores = rows.map(r => ({ ...r, score: Number(r.score) }));
    }

    return { assignment, proposal: visibleProposal, documents, rubric, blind: settings.blind, scores };
  },

  /** Step aside from an assignment, with a reason. */
  async decline(assignmentId, { coi_remarks }, user) {
    const assignment = await requireOwnAssignment(assignmentId, user);
    if (assignment.status !== 'pending') {
      throw new AppError(`This assignment is already "${assignment.status}".`, 409);
    }

    const remarks = String(coi_remarks || '').trim();
    if (!remarks) throw new BadRequestError('Give a reason for declining.');

    await reviews.decline(assignmentId, remarks.slice(0, 500));

    if (assignment.assigned_by) {
      await NotificationService.notify({
        userId:   assignment.assigned_by,
        title:    'Review declined',
        message:  `A reviewer declined an assignment: ${remarks.slice(0, 120)}`,
        icon:     'fa-user-slash',
        link:     `/research/${assignment.proposal_id}`,
        category: 'proposal_updates',
      });
    }

    return assignment.proposal_id;
  },

  /**
   * File a score sheet.
   *
   * This records a reviewer's judgement. It must not move the proposal's stage;
   * only the chair's decision does that.
   */
  async submitScoreSheet(assignmentId, { scores, comments, recommendation }, user) {
    if (!Array.isArray(scores)) throw new BadRequestError('scores must be an array.');
    if (!String(comments || '').trim()) throw new BadRequestError('Overall comments are required.');

    const result = await withTransaction(async (conn) => {
      const assignment = await reviews.lockAssignmentWithProposal(assignmentId, conn);
      if (!assignment) throw new NotFoundError('Assignment not found.');
      if (assignment.reviewer_id !== user.id) {
        throw new ForbiddenError('That assignment belongs to another reviewer.');
      }
      if (assignment.status !== 'pending') {
        throw new AppError(`This assignment is already "${assignment.status}".`, 409);
      }

      const rubric = await activeRubric(assignment.submission_type, conn);
      if (!rubric) {
        throw new AppError('No scoring instrument is active for this submission type.', 409);
      }

      // Every criterion must be scored, in range. A partial sheet is not a review.
      const given = new Map();
      for (const s of scores) {
        const value = Number(s.score);
        if (Number.isFinite(value)) given.set(Number(s.criterion_id), value);
      }
      for (const criterion of rubric.criteria) {
        const value = given.get(criterion.id);
        if (value === undefined) throw new BadRequestError(`"${criterion.label}" has not been scored.`);
        if (value < 0 || value > Number(criterion.max_score)) {
          throw new BadRequestError(`"${criterion.label}" must be scored between 0 and ${criterion.max_score}.`);
        }
      }

      const settings = await reviewSettings(conn);
      const total = weightedTotal(rubric.criteria, given);
      const rec = DECISIONS.includes(recommendation)
        ? recommendation
        : bandedRecommendation(total, settings);

      const reviewId = await reviews.createScoredReview({
        proposalId:   assignment.proposal_id,
        reviewerId:   user.id,
        assignmentId: assignment.id,
        rubricId:     rubric.id,
        recommendation: rec,
        stage:        assignment.stage,
        comments:     String(comments).trim(),
        total,
        round:        assignment.round,
      }, conn);

      const remarksBy = new Map(scores.map(s => [Number(s.criterion_id), s.remarks]));
      for (const criterion of rubric.criteria) {
        await reviews.insertScore({
          reviewId,
          criterionId: criterion.id,
          score: given.get(criterion.id),
          remarks: remarksBy.get(criterion.id)?.toString().slice(0, 500) || null,
        }, conn);
      }

      await reviews.markSubmitted(assignmentId, conn);

      return { assignment, total, recommendation: rec };
    });

    if (result.assignment.assigned_by) {
      await NotificationService.notify({
        userId:   result.assignment.assigned_by,
        title:    'Review submitted',
        message:  `A score sheet has been filed (${result.total}%, recommends ${result.recommendation}).`,
        icon:     'fa-clipboard-check',
        link:     `/research/${result.assignment.proposal_id}`,
        category: 'proposal_updates',
      });
    }

    return {
      proposalId: result.assignment.proposal_id,
      total_score: result.total,
      recommendation: result.recommendation,
    };
  },

  /**
   * The panel decision — the only use case that moves a proposal's stage.
   */
  async recordDecision(proposalId, { decision, comments, override_reason: overrideReason }, user) {
    if (!proposalId || !decision || !comments) {
      throw new BadRequestError('proposal_id, decision, and comments are required.');
    }
    if (!DECISIONS.includes(decision)) throw new BadRequestError('Invalid decision.');

    const outcome = await withTransaction(async (conn) => {
      const proposal = await reviews.findProposalForDecision(proposalId, conn);
      if (!proposal) throw new NotFoundError('Proposal not found.');
      await OrgScopeService.assertCovers(user, proposal.instructor_id);

      const targetStage = resolveTarget(decision, proposal.submission_type);
      if (!canTransition(proposal.submission_type, proposal.stage, targetStage)) {
        throw new AppError(`Cannot move from "${proposal.stage}" to "${targetStage}".`, 409);
      }

      // Quorum: enough reviewers must have filed before the panel decides. Only
      // checked at a review stage — a decision taken before a hearing was ever
      // convened has no panel to be short of.
      const settings = await reviewSettings(conn);
      let finalComments = String(comments).trim();

      if (AWAITING_OUTCOME.includes(proposal.stage) && settings.minReviewers > 0) {
        const panelStage = panelStageOf(proposal);
        const round = await currentRound(proposalId, panelStage, conn);
        const submitted = await reviews.countSubmittedInRound(proposalId, panelStage, round, conn);

        if (submitted < settings.minReviewers) {
          if (!String(overrideReason || '').trim()) {
            throw new AppError(
              `${submitted} of ${settings.minReviewers} required reviews have been filed.`,
              409,
              { payload: { reason: 'quorum', submitted_count: submitted, min_reviewers: settings.minReviewers } }
            );
          }
          // The override is part of the record, not a silent bypass.
          finalComments = `[Quorum override] ${String(overrideReason).trim()}\n\n${finalComments}`;
        }
      }

      const newStatus  = STAGE_STATUS[targetStage];
      const approvedAt = decision === 'approve' ? new Date() : null;

      await reviews.createPanelDecision({
        proposalId,
        reviewerId: user.id,
        decision,
        stage: proposal.stage,
        comments: finalComments,
      }, conn);

      await proposals.applyStageChange(proposalId, {
        status: newStatus, stage: targetStage, approvedAt,
        completedAt: targetStage === 'completed' ? new Date() : null,
      }, conn);

      return { targetStage, newStatus, finalComments };
    });

    await NotificationService.notifyProposalStatusChange(proposalId, decision);
    // Live refresh for managers' lists and the sidebar's pending-review badge.
    NotificationService.emitToMonitors('proposal_updated', {
      id: proposalId, status: outcome.newStatus, stage: outcome.targetStage,
    });

    return {
      message: DECISION_MESSAGES[decision],
      audit: {
        decision,
        stage:  outcome.targetStage,
        status: outcome.newStatus,
        comments: outcome.finalComments,
      },
    };
  },

  /**
   * Start the type-specific review track (Research Hearing for proposals,
   * In-House Review for complete papers).
   */
  async startReview(proposalId, user) {
    const proposal = await reviews.findProposalStage(proposalId);
    if (!proposal) throw new NotFoundError('Proposal not found.');
    await OrgScopeService.assertCovers(user, proposal.instructor_id);

    const targetStage = resolveTarget('start_review', proposal.submission_type);
    if (!canTransition(proposal.submission_type, proposal.stage, targetStage)) {
      throw new AppError(`Cannot move from "${proposal.stage}" to "${targetStage}".`, 409);
    }

    await reviews.startReview(proposalId, targetStage);
    NotificationService.emitToMonitors('proposal_updated', { id: proposalId, stage: targetStage });
    return targetStage;
  },

  REVIEW_STAGES,
  isChair,
};

module.exports = ReviewService;
