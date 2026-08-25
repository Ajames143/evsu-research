const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const PublicationController = require('../controllers/publicationController');

/**
 * Publication routes.
 *
 * Only faculty create publications — they are records of a researcher's own
 * output. Editing and deleting are open to the owner and to managers, which is
 * enforced per record in the service rather than by role here.
 */
router.use(verifyToken);

router.get('/', PublicationController.list);
router.post('/',       requireRole('faculty'), auditLog('create', 'publication'), PublicationController.create);
router.patch('/:id',   auditLog('update', 'publication'), PublicationController.update);
router.delete('/:id',  auditLog('delete', 'publication'), PublicationController.remove);

module.exports = router;
