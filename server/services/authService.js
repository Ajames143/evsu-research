const bcrypt = require('bcrypt');
const jwt    = require('jsonwebtoken');
const crypto = require('crypto');
const auth = require('../repositories/authRepository');
const EmailService = require('./emailService');
const { revokeSessions } = require('../middleware/auth');
const { withTransaction } = require('../data/transaction');
const { AppError, BadRequestError, UnauthorizedError, ConflictError } = require('../core/AppError');
const { logger } = require('../utils/logger');

const BCRYPT_ROUNDS = 12;

// An account locks after this many failures inside the window, on top of the
// per-IP limiter on the login route.
const MAX_LOGIN_ATTEMPTS = 5;
const LOCKOUT_MINUTES    = 15;

/** How long a password reset link stays usable. */
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

/** Login attempt bookkeeping is best-effort: the table may not exist yet. */
async function isAccountLocked(email) {
  try {
    return await auth.countRecentFailures(email, LOCKOUT_MINUTES) >= MAX_LOGIN_ATTEMPTS;
  } catch (err) {
    // Fail open, but log so this is visible in production.
    logger.warn('Account lockout check failed — failing open', { email, error: err.message });
    return false;
  }
}

async function recordLoginAttempt(email, ip, success) {
  try {
    await auth.recordLoginAttempt(email, ip, success);
  } catch {
    // Table may not exist yet — silently skip.
  }
}

/** The claims a session token carries, and what /me hands back to the client. */
function sessionClaims(user, email) {
  return {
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
}

const AuthService = {
  /**
   * Verify credentials and mint a session.
   *
   * Returns the claims and the signed token; setting the cookie is the
   * controller's job.
   */
  async login({ email, password }, clientIp) {
    if (await isAccountLocked(email)) {
      logger.warn('Login blocked — account locked', { email, ip: clientIp });
      throw new AppError(
        `Account temporarily locked due to too many failed attempts. Try again in ${LOCKOUT_MINUTES} minutes.`,
        429
      );
    }

    const user = await auth.findActiveByEmail(email);
    if (!user || !(await bcrypt.compare(password, user.password))) {
      await recordLoginAttempt(email, clientIp, false);
      logger.warn('Login failed — invalid credentials', { email, ip: clientIp });
      throw new UnauthorizedError('Invalid email or password.');
    }

    await recordLoginAttempt(email, clientIp, true);
    await auth.touchLastLogin(user.id);

    const claims = sessionClaims(user, email);
    const token = jwt.sign(claims, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || '7d',
    });

    logger.info('Login successful', { userId: user.id, email, role: user.role });
    return { claims, token };
  },

  /** Self-service registration — always as faculty, always awaiting a login. */
  async register({ first_name, last_name, email, password, department_id }) {
    if (!await auth.findDepartment(department_id)) {
      throw new BadRequestError('Please choose a valid department.');
    }
    if (await auth.findUserByEmail(email)) {
      throw new ConflictError('This email is already registered.');
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    await withTransaction(async (conn) => {
      const userId = await auth.createAccount({ email, passwordHash }, conn);
      await auth.createProfile({
        userId, departmentId: department_id, firstName: first_name, lastName: last_name,
      }, conn);
    });

    logger.info('New user registered', { email, role: 'faculty' });
  },

  listDepartments() {
    return auth.listDepartments();
  },

  /**
   * Send a one-time reset link.
   *
   * Silent about whether the address is registered — the caller always gets the
   * same answer, so this cannot be used to enumerate accounts.
   */
  async requestPasswordReset(email) {
    const user = await auth.findActiveAccountByEmail(email);
    if (!user) return;

    await auth.clearUnusedResetTokens(user.id);

    const rawToken  = crypto.randomBytes(32).toString('hex');  // 64-char hex
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

    await auth.createResetToken(user.id, tokenHash, expiresAt);

    const appUrl   = process.env.APP_URL || 'http://localhost:5173';
    const resetUrl = `${appUrl}/reset-password?token=${rawToken}`;

    const profile = await auth.findNameForUser(user.id);
    const name = profile ? `${profile.first_name} ${profile.last_name}`.trim() : email;

    await EmailService.passwordReset({ toEmail: email, toName: name, resetUrl });
    logger.info('Password reset email sent', { userId: user.id });
  },

  /** Consume a reset token and set the new password. */
  async resetPassword({ token, password }) {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    const record = await auth.findResetToken(tokenHash);

    if (!record || record.used_at || new Date(record.expires_at) < new Date()) {
      throw new BadRequestError('This reset link is invalid or has expired.');
    }

    await auth.setPassword(record.user_id, await bcrypt.hash(password, BCRYPT_ROUNDS));
    await auth.markResetTokenUsed(record.id);
    // A password reset is a security event: end every session that was open
    // under the old password, including the attacker's if there was one.
    await revokeSessions(record.user_id);

    logger.info('Password reset successful', { userId: record.user_id });
  },

  MAX_LOGIN_ATTEMPTS,
  LOCKOUT_MINUTES,
};

module.exports = AuthService;
