const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const FacultyController = require('../controllers/facultyController');

/**
 * Faculty directory routes.
 *
 * The directory and individual profiles are readable by any signed-in user;
 * creating and editing a faculty record is an admin action.
 */
router.use(verifyToken);

router.get('/', FacultyController.list);
// Registered before /:id so "meta" is not parsed as an id.
router.get('/meta/departments', FacultyController.listDepartments);
router.get('/:id', FacultyController.profile);

router.post('/',     requireRole('admin'), auditLog('create', 'faculty'), FacultyController.create);
router.patch('/:id', requireRole('admin'), auditLog('update', 'faculty'), FacultyController.update);

module.exports = router;
