const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { uploadDocuments } = require('../middleware/presentationUpload');
const DisseminationController = require('../controllers/disseminationController');

/**
 * Dissemination routes — conference presentations, patents, citations and
 * media coverage, plus the documents a presented paper carries.
 */
router.use(verifyToken);

const contributors = requireRole('faculty', 'admin', 'coordinator');

router.get('/', DisseminationController.list);
router.post('/',      contributors, auditLog('create', 'dissemination_record'), DisseminationController.create);
router.patch('/:id',  contributors, auditLog('update', 'dissemination_record'), DisseminationController.update);
router.delete('/:id', contributors, auditLog('delete', 'dissemination_record'), DisseminationController.remove);

// multipart/form-data. One optional file per named slot; uploading a slot that
// is already filled replaces what is there.
router.post('/:id/documents',
  contributors,
  uploadDocuments,
  auditLog('update', 'dissemination_record'),
  DisseminationController.attachDocuments);

router.delete('/:id/documents/:docId',
  contributors,
  auditLog('update', 'dissemination_record'),
  DisseminationController.removeDocument);

module.exports = router;
