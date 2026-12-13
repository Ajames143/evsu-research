const router = require('express').Router();
const { body } = require('express-validator');
const { verifyToken } = require('../middleware/auth');
const { authLimiter, strictLimiter } = require('../middleware/rateLimiter');
const { verifyTurnstile } = require('../middleware/turnstile');
const { validateBody } = require('../middleware/validate');
const { requireCsrfHeader } = require('../middleware/csrf');
const { appErrors } = require('../core/http/handlers');
const AuthController = require('../controllers/authController');

/** Authentication routes — sign in, register, and password reset. */

router.get('/captcha-config', AuthController.captchaConfig);

router.post('/login',
  requireCsrfHeader,
  authLimiter,
  [
    body('email').isEmail().withMessage('A valid email is required.').normalizeEmail(),
    body('password').notEmpty().withMessage('Password is required.'),
  ],
  validateBody,
  verifyTurnstile,
  AuthController.login);

router.post('/logout', verifyToken, AuthController.logout);
router.get('/me', verifyToken, AuthController.me);

router.post('/register',
  strictLimiter,
  [
    body('first_name').trim().notEmpty().withMessage('First name is required.')
      .isLength({ max: 100 }).withMessage('First name must be 100 characters or less.'),
    body('last_name').trim().notEmpty().withMessage('Last name is required.')
      .isLength({ max: 100 }).withMessage('Last name must be 100 characters or less.'),
    body('email').isEmail().withMessage('A valid email is required.').normalizeEmail(),
    body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters.')
      .matches(/[A-Z]/).withMessage('Password must contain at least one uppercase letter.')
      .matches(/[a-z]/).withMessage('Password must contain at least one lowercase letter.')
      .matches(/[0-9]/).withMessage('Password must contain at least one number.'),
    body('password_confirm').custom((val, { req }) => {
      if (val !== req.body.password) throw new Error('Passwords do not match.');
      return true;
    }),
    body('department_id').notEmpty().withMessage('Department is required.'),
  ],
  validateBody,
  verifyTurnstile,
  AuthController.register);

router.get('/departments', authLimiter, AuthController.departments);

router.get('/verify-email', strictLimiter, AuthController.verifyEmail);

router.post('/resend-verification',
  strictLimiter,
  [body('email').isEmail().withMessage('A valid email is required.').normalizeEmail()],
  validateBody,
  verifyTurnstile,
  AuthController.resendVerification);

router.post('/forgot-password',
  strictLimiter,
  [body('email').isEmail().withMessage('A valid email is required.').normalizeEmail()],
  validateBody,
  verifyTurnstile,
  AuthController.forgotPassword);

router.post('/reset-password',
  strictLimiter,
  [
    body('token').notEmpty().withMessage('Reset token is required.'),
    body('password')
      .isLength({ min: 8 }).withMessage('Password must be at least 8 characters.')
      .matches(/[A-Z]/).withMessage('Password must contain an uppercase letter.')
      .matches(/[a-z]/).withMessage('Password must contain a lowercase letter.')
      .matches(/[0-9]/).withMessage('Password must contain a number.'),
  ],
  validateBody,
  AuthController.resetPassword);

// Expected failures are rendered here, so the router answers the same way
// mounted on its own as it does inside the full app.
router.use(appErrors);

module.exports = router;
