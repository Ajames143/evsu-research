const router = require('express').Router();
const multer = require('multer');
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const VerificationController = require('../controllers/verificationController');
const { VERIFIER_ROLES, UNVERIFIER_ROLES, VERIFICATION_VIEWER_ROLES } = require('../domain/verification');

const receiveWorkbook = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 0 } }).single('workbook');

/**
 * Evidence verification of faculty-reported outputs. ORME works
 * the queue; the no-self-verification rule is checked per record in the service.
 * The M&E Officer may read the queue and the evidence, nothing more.
 */
router.use(verifyToken, requireRole(...VERIFICATION_VIEWER_ROLES));

router.get('/',        VerificationController.list);
router.get('/counts',  VerificationController.counts);
router.get('/export',  VerificationController.exportAccomplishments);
router.post('/import', requireRole('admin'), receiveWorkbook, auditLog('import', 'research_accomplishment'), VerificationController.importAccomplishments);
// Declared before /:type/:id. Each record is checked as a single verify is.
router.post('/verify-all', requireRole(...VERIFIER_ROLES), auditLog('verify_all', 'verification'), VerificationController.verifyAll);
router.get('/:type/:id', VerificationController.evidence);
router.patch('/:type/:id', requireRole(...VERIFIER_ROLES), auditLog('verify', 'verification'), VerificationController.decide);
// Admin only; the service checks the role again and that the record is verified.
router.post('/:type/:id/unverify', requireRole(...UNVERIFIER_ROLES), auditLog('unverify', 'verification'), VerificationController.unverify);

module.exports = router;
