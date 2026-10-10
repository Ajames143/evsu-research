const { logger } = require('../utils/logger');
const { AppError } = require('../core/AppError');
const Sentry = require('../utils/sentry');

/**
 * Single exit point for every failed request.
 *
 * Handlers and services throw typed errors (see core/AppError.js); this is the
 * only place that turns one into a status code and a body. Operational errors
 * (`expose`) carry a message written for the caller and are returned verbatim.
 * Anything else is an unexpected failure: still masked in production, still
 * logged with full context — and sent to Sentry when a DSN is configured.
 */
// eslint-disable-next-line no-unused-vars
const errorHandler = (err, req, res, _next) => {
  const context = {
    stack:  err.stack,
    method: req.method,
    path:   req.originalUrl,
    ip:     req.ip,
    userId: req.user?.id || null,
  };

  // Expected, caller-facing failures are not incidents — log them as warnings
  // so the error stream stays a signal of things actually going wrong.
  if (err instanceof AppError && err.expose) {
    logger.warn(err.message, context);
    const body = { error: err.message };
    if (err.details) body.details = err.details;
    if (err.payload) Object.assign(body, err.payload);
    return res.status(err.status).json(body);
  }

  // Unexpected / programmer errors — report to Sentry before responding.
  // Sentry is a no-op when SENTRY_DSN is not set, so this is safe everywhere.
  Sentry.captureException(err, {
    user: req.user ? { id: req.user.id, role: req.user.role } : undefined,
    extra: { method: req.method, path: req.originalUrl, ip: req.ip },
  });

  logger.error(err.message, context);

  if (err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ error: 'File too large. Maximum allowed size is 10 MB.' });
  }

  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Invalid JSON in request body.' });
  }

  const status  = err.status || 500;
  const message = process.env.NODE_ENV === 'production'
    ? 'An unexpected error occurred. Please try again.'
    : err.message;

  res.status(status).json({ error: message });
};

module.exports = errorHandler;

