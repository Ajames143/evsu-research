const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { appErrors } = require('../core/http/handlers');
const ReviewController = require('../controllers/reviewController');

/**
 * Review routes.
 *
 * There is no blanket admin/coordinator gate on this router: an assigned
 * reviewer may be a director or a mentor, and their authorization comes from
 * owning the assignment, not from their role. Each route states its own guard,
 * and the reviewer-facing ones authorize on ownership inside the service.
 */
router.use(verifyToken);

const chairOnly = requireRole('admin', 'coordinator');

// ── Chair: queue and panel management ──────────────────────────────────────
router.get('/', chairOnly, ReviewController.queue);
router.get('/eligible-reviewers', chairOnly, ReviewController.eligibleReviewers);

router.post('/:proposalId/assignments',
  chairOnly, auditLog('create', 'review_assignment'), ReviewController.seatPanel);
router.delete('/assignments/:id',
  chairOnly, auditLog('delete', 'review_assignment'), ReviewController.unseatReviewer);

// ── Reviewer-facing ────────────────────────────────────────────────────────
// Registered before /:proposalId/panel so "my-assignments" is never read as an id.
router.get('/my-assignments', ReviewController.myAssignments);
router.get('/assignments/:id', ReviewController.scoreSheet);
router.post('/assignments/:id/decline',
  auditLog('update', 'review_assignment'), ReviewController.decline);
router.post('/assignments/:id/submit',
  auditLog('create', 'review_score'), ReviewController.submitScoreSheet);

router.get('/:proposalId/panel', ReviewController.panel);

// ── Chair: the decision, and starting the track ────────────────────────────
router.post('/:proposalId/decision',
  chairOnly, auditLog('review_decision', 'proposal'), ReviewController.decide);
router.post('/',
  chairOnly, auditLog('review_decision', 'proposal'), ReviewController.decideLegacy);

router.patch('/:proposalId/mark',
  chairOnly, auditLog('start_review', 'proposal'), ReviewController.startReview);

router.use(appErrors);

module.exports = router;
