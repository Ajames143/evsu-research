const router = require('express').Router();
const { authenticate, requireRole } = require('../middleware/auth');
const { auditLog } = require('../middleware/auditLog');
const FormOptionController = require('../controllers/formOptionController');

/**
 * Submission form option list routes.
 *
 * Reads are open to any authenticated user (the submission form needs them);
 * writes are admin-only, matching routes/categories.js.
 */
router.use(authenticate);

router.get('/', FormOptionController.list);
router.post('/',      requireRole('admin'), auditLog('create', 'form_option'), FormOptionController.create);
router.put('/:id',    requireRole('admin'), auditLog('update', 'form_option'), FormOptionController.update);
router.delete('/:id', requireRole('admin'), auditLog('delete', 'form_option'), FormOptionController.deactivate);

module.exports = router;
