const router  = require('express').Router();
const bcrypt  = require('bcrypt');
const jwt     = require('jsonwebtoken');
const crypto  = require('crypto');
const db      = require('../config/db');
const { verifyToken, revokeSessions } = require('../middleware/auth');
const { authLimiter, strictLimiter } = require('../middleware/rateLimiter');
const { verifyTurnstile, turnstileConfig } = require('../middleware/turnstile');
const { body, validationResult } = require('express-validator');
const { logger } = require('../utils/logger');
const EmailService = require('../services/emailService');

// ── Validation helpers ────────────────────────────────────────────────────────
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ error: errors.array()[0].msg });
  }
  next();
};

// ── Account lockout helper ────────────────────────────────────────────────────
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MINUTES    = 15;

async function isAccountLocked(email) {
  try {
    const [rows] = await db.query(
      `SELECT COUNT(*) AS attempts FROM login_attempts
       WHERE email = ? AND success = 0
       AND created_at > DATE_SUB(NOW(), INTERVAL ? MINUTE)`,
      [email, LOCKOUT_MINUTES]
    );
    return rows[0].attempts >= MAX_LOGIN_ATTEMPTS;
  } catch (err) {
    // Table may not exist yet — fail open, but log so this is visible in production
    logger.warn('Account lockout check failed — failing open', { email, error: err.message });
    return false;
  }
}

async function recordLoginAttempt(email, ip, success) {
  try {
    await db.query(
      'INSERT INTO login_attempts(email, ip_address, success, created_at) VALUES(?,?,?,NOW())',
      [email, ip, success ? 1 : 0]
    );
  } catch {
    // Table may not exist yet — silently skip
  }
}

// ── GET /api/auth/captcha-config ──────────────────────────────────────────────
// Public: lets the login page know whether to render the Turnstile widget, and
// with which site key, without baking the key into the client build.
router.get('/captcha-config', (req, res) => {
  const { enabled, siteKey } = turnstileConfig();
  res.json({ enabled, siteKey: enabled ? siteKey : null });
});

// ── POST /api/auth/login ──────────────────────────────────────────────────────
router.post('/login',
  authLimiter,
  [
    body('email').isEmail().withMessage('A valid email is required.').normalizeEmail(),
    body('password').notEmpty().withMessage('Password is required.'),
  ],
  handleValidationErrors,
  verifyTurnstile,
  async (req, res, next) => {
    try {
      const { email, password } = req.body;
      const clientIp = req.ip;

      // Check account lockout
      if (await isAccountLocked(email)) {
        logger.warn('Login blocked — account locked', { email, ip: clientIp });
        return res.status(429).json({
          error: `Account temporarily locked due to too many failed attempts. Try again in ${LOCKOUT_MINUTES} minutes.`,
        });
      }

      const [rows] = await db.query(
        `SELECT u.*, i.id AS instructor_id, i.first_name, i.last_name, i.photo
         FROM users u
         LEFT JOIN faculty i ON u.id = i.user_id
         WHERE u.email = ? AND u.is_active = 1 AND u.deleted_at IS NULL`,
        [email]
      );

      const user = rows[0];
      if (!user || !(await bcrypt.compare(password, user.password))) {
        await recordLoginAttempt(email, clientIp, false);
        logger.warn('Login failed — invalid credentials', { email, ip: clientIp });
        return res.status(401).json({ error: 'Invalid email or password.' });
      }

      // Successful login — record and clear lockout context
      await recordLoginAttempt(email, clientIp, true);
      await db.query('UPDATE users SET last_login = NOW() WHERE id = ?', [user.id]);

      const payload = {
        id:            user.id,
        tv:            user.token_version || 0,   // see middleware/auth.js — session revocation
        email:         user.email,
        role:          user.role,
        position:      user.position || null,
        first_name:    user.first_name || email,
        last_name:     user.last_name  || '',
        photo:         user.photo      || null,
        instructor_id: user.instructor_id || null,
      };

      const token = jwt.sign(payload, process.env.JWT_SECRET, {
        expiresIn: process.env.JWT_EXPIRES_IN || '7d',
      });

      res.cookie('token', token, {
        httpOnly: true,
        secure:   process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge:   7 * 24 * 60 * 60 * 1000,
      });

      logger.info('Login successful', { userId: user.id, email, role: user.role });
      res.json({ user: payload, message: `Welcome back, ${payload.first_name}!` });
    } catch (err) { next(err); }
  }
);

// ── POST /api/auth/logout ─────────────────────────────────────────────────────
router.post('/logout', (_req, res) => {
  res.clearCookie('token');
  res.json({ message: 'Logged out successfully.' });
});

// ── GET /api/auth/me ──────────────────────────────────────────────────────────
router.get('/me', verifyToken, (req, res) => res.json({ user: req.user }));

// ── POST /api/auth/register ───────────────────────────────────────────────────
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
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const { first_name, last_name, email, password, department_id } = req.body;

      const [deptRows] = await db.query('SELECT id FROM departments WHERE id = ?', [department_id]);
      if (!deptRows.length)
        return res.status(400).json({ error: 'Please choose a valid department.' });

      const [existing] = await db.query('SELECT id FROM users WHERE email = ?', [email]);
      if (existing.length)
        return res.status(409).json({ error: 'This email is already registered.' });

      const hashed = await bcrypt.hash(password, 12);
      const conn   = await db.getConnection();
      await conn.beginTransaction();
      try {
        const [ur] = await conn.query(
          "INSERT INTO users (email,password,role,is_active,created_at,updated_at) VALUES(?,?,'faculty',1,NOW(),NOW())",
          [email, hashed]
        );
        await conn.query(
          'INSERT INTO faculty(user_id,department_id,first_name,last_name,created_at,updated_at) VALUES(?,?,?,?,NOW(),NOW())',
          [ur.insertId, department_id, first_name, last_name]
        );
        await conn.commit();
        conn.release();
        logger.info('New user registered', { email, role: 'faculty' });
        res.status(201).json({ message: 'Account created! Please log in.' });
      } catch (e) { await conn.rollback(); conn.release(); throw e; }
    } catch (err) { next(err); }
  }
);

// ── GET /api/auth/departments ─────────────────────────────────────────────────
router.get('/departments', authLimiter, async (_req, res, next) => {
  try {
    const [rows] = await db.query('SELECT id,name,college FROM departments ORDER BY name');
    res.json(rows);
  } catch (err) { next(err); }
});

// ── POST /api/auth/forgot-password ──────────────────────────────────────────
// Sends a one-time reset link to the registered email.
// We always return 200 so as not to disclose whether an email is registered.
router.post('/forgot-password',
  strictLimiter,
  [ body('email').isEmail().withMessage('A valid email is required.').normalizeEmail() ],
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const { email } = req.body;
      const appUrl    = process.env.APP_URL || 'http://localhost:5173';

      const [rows] = await db.query(
        'SELECT id, email FROM users WHERE email = ? AND is_active = 1 AND deleted_at IS NULL',
        [email]
      );

      if (rows.length > 0) {
        const user = rows[0];

        // Invalidate any existing unused tokens for this user
        await db.query(
          'DELETE FROM password_reset_tokens WHERE user_id = ? AND used_at IS NULL',
          [user.id]
        );

        // Generate a cryptographically secure random token
        const rawToken  = crypto.randomBytes(32).toString('hex');  // 64-char hex
        const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
        const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

        await db.query(
          'INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)',
          [user.id, tokenHash, expiresAt]
        );

        const resetUrl = `${appUrl}/reset-password?token=${rawToken}`;

        // Fetch name for email greeting
        const [instrRows] = await db.query(
          'SELECT first_name, last_name FROM faculty WHERE user_id = ?',
          [user.id]
        );
        const name = instrRows[0]
          ? `${instrRows[0].first_name} ${instrRows[0].last_name}`.trim()
          : email;

        await EmailService.passwordReset({ toEmail: email, toName: name, resetUrl });
        logger.info('Password reset email sent', { userId: user.id });
      }

      // Always return 200 — do not leak whether the email is registered
      res.json({ message: 'If that email is registered, you will receive a reset link shortly.' });
    } catch (err) { next(err); }
  }
);

// ── POST /api/auth/reset-password ────────────────────────────────────────────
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
  handleValidationErrors,
  async (req, res, next) => {
    try {
      const { token, password } = req.body;
      const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

      const [rows] = await db.query(
        `SELECT prt.id, prt.user_id, prt.expires_at, prt.used_at
         FROM password_reset_tokens prt
         WHERE prt.token_hash = ?`,
        [tokenHash]
      );

      const record = rows[0];

      if (!record || record.used_at || new Date(record.expires_at) < new Date()) {
        return res.status(400).json({ error: 'This reset link is invalid or has expired.' });
      }

      const hashed = await bcrypt.hash(password, 12);

      await db.query('UPDATE users SET password = ?, updated_at = NOW() WHERE id = ?', [hashed, record.user_id]);
      await db.query('UPDATE password_reset_tokens SET used_at = NOW() WHERE id = ?', [record.id]);
      // A password reset is a security event: end every session that was open
      // under the old password, including the attacker's if there was one.
      await revokeSessions(record.user_id);

      logger.info('Password reset successful', { userId: record.user_id });
      res.json({ message: 'Password updated successfully. You may now log in.' });
    } catch (err) { next(err); }
  }
);

module.exports = router;
