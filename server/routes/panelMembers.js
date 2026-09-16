const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { appErrors } = require('../core/http/handlers');
const PanelMemberController = require('../controllers/panelMemberController');

/**
 * Panel membership — who may sit on which cluster's panel, and on which track.
 *
 * Admin-only end to end, like routes/users.js: this is roster maintenance, not
 * part of any one review. Chairs read the resulting eligibility through
 * /api/reviews/eligible-reviewers instead.
 */
router.use(verifyToken, requireRole('admin'));

router.get('/', PanelMemberController.roster);
router.put('/:userId', auditLog('update', 'panel_member'), PanelMemberController.replaceForUser);

router.use(appErrors);

module.exports = router;
