const rateLimit = require('express-rate-limit');

/**
 * Shared window for every limiter, in milliseconds.
 * RATE_LIMIT_WINDOW (minutes) is documented in .env.example; until now nothing
 * read it and the window was hardcoded to 15 minutes regardless.
 */
const WINDOW_MINUTES = parseInt(process.env.RATE_LIMIT_WINDOW, 10) || 15;
const WINDOW_MS = WINDOW_MINUTES * 60 * 1000;

/**
 * General API rate limiter.
 * 1000 requests per window per IP — a single SPA page view fans out into many
 * GET requests, so the old 100 ceiling tripped during normal browsing.
 */
const apiLimiter = rateLimit({
  windowMs: WINDOW_MS,
  max: parseInt(process.env.RATE_LIMIT_MAX, 10) || 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again later.' },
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

module.exports = { apiLimiter, authLimiter, strictLimiter, WINDOW_MS, WINDOW_MINUTES };
