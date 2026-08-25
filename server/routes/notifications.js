const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const NotificationController = require('../controllers/notificationController');

router.use(verifyToken);

router.get('/', NotificationController.list);
// Registered before /:id so "read-all" is not parsed as an id.
router.patch('/read-all',  NotificationController.markAllRead);
router.patch('/:id/read',  NotificationController.markRead);
router.delete('/:id',      NotificationController.remove);

module.exports = router;
