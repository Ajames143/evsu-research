const rateLimit = require('express-rate-limit');
const jwt = require('jsonwebtoken');

/**
 * Shared window for every limiter, in milliseconds.
 * RATE_LIMIT_WINDOW (minutes) is documented in .env.example; until now nothing
 * read it and the window was hardcoded to 15 minutes regardless.
 */
const WINDOW_MINUTES = parseInt(process.env.RATE_LIMIT_WINDOW, 10) || 15;
const WINDOW_MS = WINDOW_MINUTES * 60 * 1000;

/** Anonymous requests per window per IP. */
const IP_MAX = parseInt(process.env.RATE_LIMIT_MAX, 10) || 1000;
/** Signed-in requests per window per account. */
const USER_MAX = parseInt(process.env.RATE_LIMIT_USER_MAX, 10) || 3000;

const IDENTITY = Symbol('rateLimitIdentity');

/**
 * Who a request is counted against: the signed-in account when it carries a
 * token with a valid signature, otherwise its IP.
 *
 * Counting signed-in traffic per IP locked everyone out together: a page view
 * fans out into 20-30 API calls, so one busy user spent the whole 1000-call
 * budget in about 40 page loads, and users behind one campus NAT or proxy
 * shared it. Only the signature is checked here (cheap, no database); a
 * revoked or deactivated account is still refused by verifyToken afterwards.
 * A forged or expired token falls back to the IP, so it cannot buy a fresh
 * budget.
 */
function rateLimitIdentity(req) {
  if (req[IDENTITY]) return req[IDENTITY];
  const token = req.cookies?.token
    || (req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : null);
  let identity = { kind: 'ip', key: `ip:${req.ip}` };
  if (token && process.env.JWT_SECRET) {
    try {
      const { id } = jwt.verify(token, process.env.JWT_SECRET);
      if (Number.isInteger(Number(id)) && Number(id) > 0) identity = { kind: 'user', key: `user:${Number(id)}` };
    } catch {
      // Invalid or expired: counted by IP.
    }
  }
  req[IDENTITY] = identity;
  return identity;
}

/**
 * The session check every page makes on load. If it were throttled the app
 * would read the 429 as "signed out" and send a signed-in user to the login
 * page; skipped only for a request that carries a valid token.
 */
function isSignedInSessionCheck(req) {
  return req.method === 'GET'
    && req.originalUrl.split('?')[0] === '/api/auth/me'
    && rateLimitIdentity(req).kind === 'user';
}

/**
 * General API rate limiter: per account when signed in (USER_MAX), per IP
 * otherwise (IP_MAX).
 */
const apiLimiter = rateLimit({
  windowMs: WINDOW_MS,
  max: req => (rateLimitIdentity(req).kind === 'user' ? USER_MAX : IP_MAX),
  keyGenerator: req => rateLimitIdentity(req).key,
  skip: isSignedInSessionCheck,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: `Too many requests. Please wait a few minutes and try again.` },
});

/**
 * Strict auth rate limiter.
 * 5 login attempts per 15 minutes per IP.
 */
const authLimiter = rateLimit({
  windowMs: WINDOW_MS,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: `Too many login attempts. Please try again in ${WINDOW_MINUTES} minutes.` },
  skipSuccessfulRequests: true,
});

/**
 * Strict limiter for sensitive operations (password change, account creation).
 * 10 requests per 15 minutes per IP.
 */
const strictLimiter = rateLimit({
  windowMs: WINDOW_MS,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests for this operation. Please try again later.' },
});

/**
 * Export rate limiter.
 * Building an in-memory Excel workbook over thousands of rows is expensive;
 * 5 exports per window per IP is more than enough for legitimate oversight use
 * and prevents a compromised or careless account from hammering the endpoint.
 */
const exportLimiter = rateLimit({
  windowMs: WINDOW_MS,
  max: parseInt(process.env.EXPORT_RATE_LIMIT_MAX, 10) || 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many export requests. Please wait before exporting again.' },
});

module.exports = { apiLimiter, authLimiter, strictLimiter, exportLimiter, rateLimitIdentity, WINDOW_MS, WINDOW_MINUTES, IP_MAX, USER_MAX };
