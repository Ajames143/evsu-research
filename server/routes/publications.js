const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { uploadDocument } = require('../middleware/publicationUpload');
const PublicationController = require('../controllers/publicationController');

/**
 * Publication routes.
 *
 * Faculty create their own publications; admins and coordinators may create
 * them on a researcher's behalf. Ownership and organisation scope are
 * enforced per record in the service.
 */
router.use(verifyToken);

router.get('/', PublicationController.list);
router.post('/',       requireRole('faculty', 'admin', 'coordinator'), auditLog('create', 'publication'), PublicationController.create);
router.patch('/:id',   auditLog('update', 'publication'), PublicationController.update);
router.delete('/:id',  auditLog('delete', 'publication'), PublicationController.remove);

// multipart/form-data, field name "document". One optional PDF of the paper;
// uploading again replaces what is there. Same owner-or-manager rule as an
// edit, checked per record in the service.
router.post('/:id/document',
  uploadDocument,
  auditLog('update', 'publication'),
  PublicationController.attachDocument);

router.delete('/:id/document',
  auditLog('update', 'publication'),
  PublicationController.removeDocument);

module.exports = router;
