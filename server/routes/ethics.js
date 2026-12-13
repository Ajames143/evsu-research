const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const EthicsController = require('../controllers/ethicsController');

/**
 * Ethics review routes.
 */
router.use(verifyToken);

router.get('/', requireRole('admin', 'coordinator', 'ethics_reviewer'), EthicsController.listQueue);
router.get('/members', requireRole('admin', 'coordinator'), EthicsController.committeeMembers);
router.get('/:proposalId', EthicsController.findForProposal);

router.post('/:proposalId/assignments',
  requireRole('admin', 'coordinator'),
  auditLog('create', 'ethics_review_assignment'),
  EthicsController.assignReviewers);

router.post('/:proposalId/submit',
  requireRole('faculty', 'admin', 'coordinator'),
  auditLog('create', 'ethics_review'),
  EthicsController.submit);

router.patch('/:proposalId/decision',
  requireRole('admin', 'coordinator', 'ethics_reviewer'),
  auditLog('update', 'ethics_review'),
  EthicsController.recordDecision);

module.exports = router;
