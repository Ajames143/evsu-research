const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { uploadCertificateTemplate } = require('../middleware/certificateTemplateUpload');
const CertificateController = require('../controllers/certificateController');

router.use(verifyToken);

// List certificate requests (scoped by role in service)
router.get('/', CertificateController.list);

// Unread/pending count for sidebar badge
router.get('/pending-count', CertificateController.pendingCount);

// System settings for signatories & template defaults
router.get('/settings', CertificateController.getSettings);
router.put('/settings',
  requireRole(['admin', 'coordinator']),
  auditLog('update', 'certificate_settings'),
  CertificateController.updateSettings
);

// Template upload (.docx or .pdf)
router.post('/template',
  requireRole(['admin', 'coordinator']),
  uploadCertificateTemplate,
  auditLog('upload', 'certificate_template'),
  CertificateController.uploadTemplate
);

// Revert to the built-in layout
router.delete('/template',
  requireRole(['admin', 'coordinator']),
  auditLog('delete', 'certificate_template'),
  CertificateController.clearTemplate
);

// Publication certificate history
router.get('/publication/:pubId', CertificateController.byPublication);

// Single certificate details
router.get('/:id', CertificateController.getById);

// The certificate as it should be drawn — built-in layout, a filled-in Word
// template, or a PDF template served as-is.
router.get('/:id/render', CertificateController.render);

// Faculty submits a certificate generation request
router.post('/request',
  auditLog('create', 'research_certificate'),
  CertificateController.request
);

// Admin / RMEO staff approves & generates certificate
router.post('/:id/approve',
  requireRole(['admin', 'coordinator', 'director', 'staff']),
  auditLog('approve', 'research_certificate'),
  CertificateController.approve
);

// Admin marks ready for pickup
router.post('/:id/ready',
  requireRole(['admin', 'coordinator', 'director', 'staff']),
  auditLog('update', 'research_certificate'),
  CertificateController.readyForPickup
);

// Admin declines request
router.post('/:id/reject',
  requireRole(['admin', 'coordinator', 'director', 'staff']),
  auditLog('reject', 'research_certificate'),
  CertificateController.reject
);

module.exports = router;
