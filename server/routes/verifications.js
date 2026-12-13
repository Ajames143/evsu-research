const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const VerificationController = require('../controllers/verificationController');
const { VERIFIER_ROLES } = require('../domain/verification');

/**
 * Evidence verification of faculty-reported outputs. ORME works
 * the queue; the no-self-verification rule is checked per record in the service.
 */
router.use(verifyToken, requireRole(...VERIFIER_ROLES));

router.get('/',        VerificationController.list);
router.get('/counts',  VerificationController.counts);
router.get('/:type/:id', VerificationController.evidence);
router.patch('/:type/:id', auditLog('verify', 'verification'), VerificationController.decide);

module.exports = router;
