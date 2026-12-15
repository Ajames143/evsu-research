const { allowOfficerRequest } = require('../domain/meOfficerAccess');
const jwt = require('jsonwebtoken');
const authRepository = require('../repositories/authRepository');

/**
 * How long a verified user record stays cached, in milliseconds.
 *
 * verifyToken re-checks the user row on every request so that deactivating,
 * deleting, demoting or password-resetting an account takes effect immediately
 * rather than at token expiry (audit finding A-3). Doing that as a database
 * round-trip per request would be wasteful on list pages that fire several
 * calls at once, so results are cached briefly. The cache is invalidated
 * eagerly by invalidateUser() wherever the server itself makes the change; the
 * TTL only bounds staleness for changes made outside this process (e.g. a
 * direct SQL edit).
 */
const USER_CACHE_TTL_MS = 15_000;

/** userId -> { at: epochMs, row: {...} | null } */
const userCache = new Map();

/**
 * Drop a user from the verification cache so the next request re-reads them.
 * Call this immediately after changing is_active, deleted_at, role or
 * token_version for that user.
 */
function invalidateUser(userId) {
  userCache.delete(Number(userId));
}

async function loadUser(userId) {
  const cached = userCache.get(userId);
  if (cached && Date.now() - cached.at < USER_CACHE_TTL_MS) return cached.row;

  const row = (await authRepository.findSessionUser(userId)) || null;
  userCache.set(userId, { at: Date.now(), row });
  return row;
}

/** Resolve current account state for any JWT-backed transport. */
async function validateSessionPayload(payload) {
  const userId = Number(payload?.id);
  if (!Number.isInteger(userId) || userId <= 0) {
    return { ok: false, reason: 'invalid' };
  }

  const user = await loadUser(userId);
  if (!user || user.deleted_at || !user.is_active) {
    return { ok: false, reason: 'inactive' };
  }
  if (Number(payload.tv ?? 0) !== Number(user.token_version)) {
    return { ok: false, reason: 'revoked' };
  }

  return {
    ok: true,
    user: {
      ...payload,
      role: user.role,
      position: user.position,
      scope_campus: user.scope_campus || null,
      scope_college: user.scope_college || null,
      scope_department_id: user.scope_department_id || null,
      // Same person's faculty profile, for a login that does not hold it (migration 113).
      linked_faculty_id: user.linked_faculty_id || null,
    },
  };
}

/**
 * Bump a user's token_version, invalidating every JWT already issued to them,
 * and clear them from the cache. Used on deactivate, delete, role change and
 * password change.
 */
async function revokeSessions(userId) {
  await authRepository.bumpTokenVersion(userId);
  invalidateUser(userId);
}

/**
 * Middleware — verifies the JWT from an httpOnly cookie or Authorization
 * header, then confirms the account behind it is still valid.
 *
 * A signature check alone is not enough: role, is_active and deleted_at are
 * read at login and frozen into a 7-day token, so without this the account
 * lifecycle actions in User Management had no effect on live sessions.
 */
const verifyToken = async (req, res, next) => {
  const token =
    req.cookies?.token ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : null);

  if (!token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    res.clearCookie('token');
    return res.status(401).json({ error: 'Invalid or expired session. Please log in again.' });
  }

  try {
    const session = await validateSessionPayload(payload);

    if (!session.ok && session.reason === 'inactive') {
      res.clearCookie('token');
      return res.status(401).json({ error: 'This account is no longer active. Please contact an administrator.' });
    }
    if (!session.ok) {
      res.clearCookie('token');
      return res.status(401).json({ error: 'Your session has ended. Please log in again.' });
    }

    // Role and position come from the database, not the token, so a role change
    // applies on the very next request instead of at the next login.
    // Organisational scope (migration 085) is read live for the same reason.
    if (session.user.role === 'monitoring_viewer' && !allowOfficerRequest(req)) {
      return res.status(403).json({ error: 'This action is outside the M&E Officer workspace.' });
    }
    req.user = session.user;
    next();
  } catch (err) {
    next(err);
  }
};

/** Alias used by routes that import `authenticate` */
const authenticate = verifyToken;

// requireRole lives in ./roles.js — re-exported here so routes that already
// import it from this file don't need to change.
const { requireRole } = require('./roles');

module.exports = {
  verifyToken,
  authenticate,
  requireRole,
  revokeSessions,
  invalidateUser,
  USER_CACHE_TTL_MS,
  validateSessionPayload,
};
