const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const UserController = require('../controllers/userController');

/** User management — admin only, end to end. */
router.use(verifyToken, requireRole('admin'));

router.get('/', UserController.list);
router.post('/',              auditLog('create', 'user'),        UserController.create);
router.post('/:id/review-assignments', auditLog('create', 'review_assignment'), UserController.assignExternalReviewer);
router.patch('/:id',          auditLog('update', 'user'),        UserController.update);
router.patch('/:id/toggle',   auditLog('toggle_active', 'user'), UserController.toggleActive);
router.delete('/:id',         auditLog('delete', 'user'),        UserController.remove);

module.exports = router;
