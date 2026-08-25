const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { strictLimiter } = require('../middleware/rateLimiter');
const { auditLog } = require('../middleware/auditLog');
const { uploadPhoto } = require('../middleware/photoUpload');
const SettingsController = require('../controllers/settingsController');

/** The signed-in user's own account settings. */
router.use(verifyToken);

router.get('/', SettingsController.profile);
router.patch('/profile', SettingsController.updateProfile);
router.post('/photo', uploadPhoto, SettingsController.uploadPhoto);
router.patch('/password',
  strictLimiter,
  auditLog('password_change', 'user'),
  SettingsController.changePassword);
router.patch('/notifications', SettingsController.saveNotificationPrefs);

module.exports = router;
