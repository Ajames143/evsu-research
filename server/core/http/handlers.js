const { AppError } = require('../AppError');
const { sendError } = require('../../utils/response');
const { logger } = require('../../utils/logger');

/**
 * Controller adapters — the only place in the system that turns a thrown
 * domain error into an HTTP response.
 *
 * Two exist because the API has two response conventions, and this refactor
 * preserves both exactly rather than silently re-shaping any endpoint's body:
 *
 *   handle()    — routers whose failures are `{ error }`.
 *   envelope()  — routers on the `{ success, data|error }` envelope from
 *                 utils/response.js.
 *
 * `appErrors` lets a router render its own expected failures, so it behaves
 * the same mounted on its own as it does inside the full app.
 */

/** Renders an operational error as `{ error }` — the plain convention. */
function renderAppError(err, res) {
  const body = { error: err.message };
  if (err.details) body.details = err.details;
  if (err.payload) Object.assign(body, err.payload);
  return res.status(err.status).json(body);
}

/** Wrap a handler so a rejected promise reaches an error handler. */
const handle = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

/**
 * Router-scoped error middleware for expected, caller-facing failures.
 *
 * Anything else — an unexpected throw, a driver failure — is passed on to the
 * global handler, which stays responsible for logging and masking it.
 */
const appErrors = (err, req, res, next) => {
  if (err instanceof AppError && err.expose) {
    logger.warn(err.message, { method: req.method, path: req.originalUrl, userId: req.user?.id || null });
    return renderAppError(err, res);
  }
  return next(err);
};

/**
 * Wrap an envelope-style handler.
 *
 * Typed errors keep their own status and message; anything unexpected is logged
 * and reported as `fallback` with a 500, so an internal failure never leaks a
 * driver message to the client.
 *
 * @param {string} fallback — caller-facing message for an unexpected failure
 */
const envelope = (fallback) => (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (err) {
    if (err instanceof AppError) {
      // A few checks predate the envelope and answer with a plain { error }
      // body. `bare` keeps those responses byte-for-byte what they were.
      if (err.bare) return renderAppError(err, res);
      return sendError(res, err.status, err.message, err.details);
    }
    logger.error(`${req.method} ${req.originalUrl} failed`, { error: err.message, stack: err.stack });
    return sendError(res, 500, fallback);
  }
};

module.exports = { handle, envelope, appErrors };
