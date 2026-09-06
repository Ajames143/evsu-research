const router = require('express').Router();
const { verifyToken, requireRole } = require('../middleware/auth');
const { auditLog } = require('../middleware/auditLog');
const SiteSettingsController = require('../controllers/siteSettingsController');

/**
 * GET /api/site-settings
 * Returns the public-facing site settings that the submission forms need.
 * Requires a valid session (no role restriction — faculty must read these).
 */
router.get('/', verifyToken, SiteSettingsController.get);

/**
 * PUT /api/site-settings
 * Body: { form_instructions_proposal?: string[], form_instructions_complete_paper?: string[] }
 * Admin-only — updates one or both instruction lists.
 */
router.put('/',
  verifyToken,
  requireRole('admin'),
  auditLog('update', 'system_settings'),
  SiteSettingsController.update);

module.exports = router;
