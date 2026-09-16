const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const CommercializationController = require('../controllers/commercializationController');

/** Commercialization routes — assessment and market validation through licensing and commercialization. */
router.use(verifyToken);

const contributors = requireRole('faculty', 'admin', 'coordinator');

router.get('/', CommercializationController.list);
router.post('/',      contributors, auditLog('create', 'commercialization_record'), CommercializationController.create);
router.patch('/:id',  contributors, auditLog('update', 'commercialization_record'), CommercializationController.update);
router.delete('/:id', contributors, auditLog('delete', 'commercialization_record'), CommercializationController.remove);

module.exports = router;
