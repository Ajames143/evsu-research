const ReviewService = require('../services/reviewService');
const { handle } = require('../core/http/handlers');
const { toId } = require('../core/ids');

const proposalId   = (req) => toId(req.params.proposalId, 'proposalId');
const assignmentId = (req) => toId(req.params.id);

const ReviewController = {
  queue: handle(async (req, res) => {
    res.json(await ReviewService.queue(req.query, req.user));
  }),

  eligibleReviewers: handle(async (req, res) => {
    res.json(await ReviewService.eligibleReviewers(req.query.proposal_id));
  }),

  seatPanel: handle(async (req, res) => {
    const id = proposalId(req);
    const { panel, audit } = await ReviewService.seatPanel(id, req.body, req.user);

    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = audit;
    res.status(201).json({ message: 'Panel updated.', panel });
  }),

  unseatReviewer: handle(async (req, res) => {
    res.locals.auditEntityId = await ReviewService.unseatReviewer(assignmentId(req));
    res.json({ message: 'Reviewer removed from the panel.' });
  }),

  panel: handle(async (req, res) => {
    res.json(await ReviewService.panel(proposalId(req), req.user));
  }),

  myAssignments: handle(async (req, res) => {
    res.json(await ReviewService.myAssignments(req.user, req.query));
  }),

  scoreSheet: handle(async (req, res) => {
    res.json(await ReviewService.scoreSheet(assignmentId(req), req.user));
  }),

  decline: handle(async (req, res) => {
    res.locals.auditEntityId = await ReviewService.decline(assignmentId(req), req.body, req.user);
    res.json({ message: 'Assignment declined.' });
  }),

  submitScoreSheet: handle(async (req, res) => {
    const id = assignmentId(req);
    const { proposalId: propId, total_score, recommendation } =
      await ReviewService.submitScoreSheet(id, req.body, req.user);

    res.locals.auditEntityId  = propId;
    res.locals.auditNewValues = { assignment_id: id, total_score, recommendation };
    res.status(201).json({ message: 'Review submitted.', total_score, recommendation });
  }),

  decide: handle(async (req, res) => {
    const id = proposalId(req);
    const { message, audit } = await ReviewService.recordDecision(id, req.body, req.user);

    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = audit;
    res.json({ message });
  }),

  /**
   * The pre-panel shape of the same act, kept so a client build deployed before
   * the split keeps working. Prefer POST /:proposalId/decision.
   */
  decideLegacy: handle(async (req, res) => {
    const id = parseInt(req.body.proposal_id, 10) || null;
    const { message, audit } = await ReviewService.recordDecision(id, req.body, req.user);

    res.locals.auditEntityId  = id;
    res.locals.auditNewValues = audit;
    res.json({ message });
  }),

  startReview: handle(async (req, res) => {
    const stage = await ReviewService.startReview(proposalId(req), req.user);
    res.json({ success: true, stage });
  }),
};

module.exports = ReviewController;
