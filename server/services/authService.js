const bcrypt = require('bcrypt');
const jwt    = require('jsonwebtoken');
const crypto = require('crypto');
const auth = require('../repositories/authRepository');
const EmailService = require('./emailService');
const { invalidateUser } = require('../middleware/auth');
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

/** How long an email verification link stays usable. */
const VERIFICATION_TOKEN_TTL_HOURS = parseInt(process.env.EMAIL_VERIFICATION_TTL_HOURS || '24', 10);
const VERIFICATION_TOKEN_TTL_MS = VERIFICATION_TOKEN_TTL_HOURS * 60 * 60 * 1000;

/**
 * When ALLOWED_EMAIL_DOMAINS is set (comma-separated list, e.g. "evsu.edu.ph"),
 * only addresses whose domain is in that list may self-register.
 * If the env var is absent or empty the check is skipped (safe for development).
 */
function assertAllowedDomain(email) {
  const raw = (process.env.ALLOWED_EMAIL_DOMAINS || '').trim();
  if (!raw) return; // no restriction configured

  const allowed = raw.split(',').map(d => d.trim().toLowerCase()).filter(Boolean);
  const domain  = email.split('@')[1]?.toLowerCase() || '';

  if (!allowed.includes(domain)) {
    throw new BadRequestError(
      `Registration is restricted to institutional email addresses (${allowed.join(', ')}).`
    );
  }
}

/** Login attempt bookkeeping is best-effort: the table may not exist yet. */
async function isAccountLocked(email, clientIp) {
  try {
    return await auth.countRecentFailures(email, clientIp, LOCKOUT_MINUTES) >= MAX_LOGIN_ATTEMPTS;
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
    if (await isAccountLocked(email, clientIp)) {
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
      expiresIn: process.env.JWT_EXPIRES_IN || '8h',
    });

    logger.info('Login successful', { userId: user.id, email, role: user.role });
    // Organisational scope (migration 085) is not in the token — verifyToken reads it
    // live — but the client needs it straight away, before its first /auth/me.
    const scope = {
      scope_campus: user.scope_campus || null,
      scope_college: user.scope_college || null,
      scope_department_id: user.scope_department_id || null,
    };
    return { claims, token, scope };
  },

  /** Self-service registration — creates an inactive account awaiting email verification. */
  async register({ first_name, last_name, email, password, department_id }) {
    // 1. Domain allowlist (no-op when ALLOWED_EMAIL_DOMAINS is unset)
    assertAllowedDomain(email);

    // 2. Validate department and uniqueness
    if (!await auth.findDepartment(department_id)) {
      throw new BadRequestError('Please choose a valid department.');
    }
    if (await auth.findUserByEmail(email)) {
      throw new ConflictError('This email is already registered.');
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    // 3. Create account (is_active = 0 by DB default) + faculty profile
    let userId;
    await withTransaction(async (conn) => {
      userId = await auth.createAccount({ email, passwordHash }, conn);
      await auth.createProfile({
        userId, departmentId: department_id, firstName: first_name, lastName: last_name,
      }, conn);
    });

    // 4. Issue a verification token and send the email
    const rawToken  = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS);

    await auth.createVerificationToken(userId, tokenHash, expiresAt);

    const appUrl     = process.env.APP_URL || 'http://localhost:5173';
    const verifyUrl  = `${appUrl}/verify-email?token=${rawToken}`;
    const toName     = `${first_name} ${last_name}`.trim();

    const sent = await EmailService.verifyEmail({ toEmail: email, toName, verifyUrl });
    if (!sent) {
      logger.warn('Verification email was not delivered; user can request a resend', { userId });
    }

    logger.info('New faculty registered — awaiting email verification', { email });
  },

  /** Consume a verification token and activate the account. */
  async verifyEmail(token) {
    if (!token) throw new BadRequestError('Verification token is required.');

    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    let userId;
    await withTransaction(async (conn) => {
      const record = await auth.findVerificationToken(tokenHash, conn, { forUpdate: true });
      if (!record || record.used_at || new Date(record.expires_at) < new Date()) {
        throw new BadRequestError('This verification link is invalid or has expired.');
      }
      userId = record.user_id;
      await auth.activateAccount(record.user_id, conn);
      await auth.markVerificationTokenUsed(record.id, conn);
    });

    logger.info('Email verified — account activated', { userId });
  },

  listDepartments() {
    return auth.listDepartments();
  },

  /**
   * Issue a fresh verification link without revealing whether an address is
   * registered. This lets users recover from expired links or a temporary
   * SMTP outage without creating duplicate accounts.
   */
  async resendVerification(email) {
    const user = await auth.findUserByEmail(email);
    if (!user || user.is_active || user.deleted_at) return;

    await auth.clearUnusedVerificationTokens(user.id);

    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + VERIFICATION_TOKEN_TTL_MS);
    await auth.createVerificationToken(user.id, tokenHash, expiresAt);

    const profile = await auth.findNameForUser(user.id);
    const toName = profile ? `${profile.first_name} ${profile.last_name}`.trim() : email;
    const appUrl = process.env.APP_URL || 'http://localhost:5173';
    const verifyUrl = `${appUrl}/verify-email?token=${rawToken}`;
    const sent = await EmailService.verifyEmail({ toEmail: email, toName, verifyUrl });
    if (!sent) logger.warn('Verification resend was not delivered', { userId: user.id });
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
    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
    let userId;
    await withTransaction(async (conn) => {
      const record = await auth.findResetToken(tokenHash, conn, { forUpdate: true });
      if (!record || record.used_at || new Date(record.expires_at) < new Date()) {
        throw new BadRequestError('This reset link is invalid or has expired.');
      }
      userId = record.user_id;
      await auth.setPassword(record.user_id, passwordHash, conn);
      await auth.markResetTokenUsed(record.id, conn);
      await auth.bumpTokenVersion(record.user_id, conn);
    });
    invalidateUser(userId);

    logger.info('Password reset successful', { userId });
  },

  MAX_LOGIN_ATTEMPTS,
  LOCKOUT_MINUTES,
};

module.exports = AuthService;
