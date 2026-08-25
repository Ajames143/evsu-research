const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { strictLimiter } = require('../middleware/rateLimiter');
const ProgressController = require('../controllers/progressController');

router.use(verifyToken);

router.get('/', ProgressController.list);
router.post('/',
  requireRole('faculty', 'admin', 'coordinator'),
  strictLimiter,
  ProgressController.add);

module.exports = router;
