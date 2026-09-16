const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const ReportingPeriodController = require('../controllers/reportingPeriodController');

/** Reporting periods (migration 084). Every period picker reads them; the ORME Head maintains them. */
router.use(verifyToken);

router.get('/', ReportingPeriodController.list);

router.use(requireRole('admin'));
router.post('/',      auditLog('create', 'reporting_period'), ReportingPeriodController.create);
router.put('/:id',    auditLog('update', 'reporting_period'), ReportingPeriodController.update);
router.delete('/:id', auditLog('delete', 'reporting_period'), ReportingPeriodController.remove);

module.exports = router;
