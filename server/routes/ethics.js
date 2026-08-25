const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const EthicsController = require('../controllers/ethicsController');

/**
 * Ethics review routes.
 */
router.use(verifyToken);

router.get('/', requireRole('admin', 'coordinator'), EthicsController.listQueue);
router.get('/:proposalId', EthicsController.findForProposal);

router.post('/:proposalId/submit',
  requireRole('faculty', 'admin', 'coordinator'),
  auditLog('create', 'ethics_review'),
  EthicsController.submit);

router.patch('/:proposalId/decision',
  requireRole('admin', 'coordinator'),
  auditLog('update', 'ethics_review'),
  EthicsController.recordDecision);

module.exports = router;
