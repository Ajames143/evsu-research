const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const TechTransferController = require('../controllers/techTransferController');

/** Technology transfer routes — assessment through transfer and utilization, with the IP pipeline alongside. */
router.use(verifyToken);

const contributors = requireRole('faculty', 'admin', 'coordinator');

router.get('/',    TechTransferController.list);
router.get('/:id', TechTransferController.find);
router.post('/',      contributors, auditLog('create', 'tech_transfer'), TechTransferController.create);
router.patch('/:id',  contributors, auditLog('update', 'tech_transfer'), TechTransferController.update);
router.delete('/:id', contributors, auditLog('delete', 'tech_transfer'), TechTransferController.remove);

module.exports = router;
