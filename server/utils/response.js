/**
 * Standardized API response helpers.
 *
 * Envelope format:
 *   { success: boolean, data?: any, meta?: object, message?: string, error?: string }
 */

/**
 * Send a success response.
 * @param {import('express').Response} res
 * @param {*} data   — response payload
 * @param {object} [meta]    — pagination / extra metadata
 * @param {string} [message] — optional success message
 * @param {number} [status]  — HTTP status (default 200)
 */
function sendSuccess(res, data = null, { meta, message, status = 200 } = {}) {
  const body = { success: true };
  if (data !== null && data !== undefined) body.data = data;
  if (meta)    body.meta    = meta;
  if (message) body.message = message;
  return res.status(status).json(body);
}

/**
 * Send an error response.
 * @param {import('express').Response} res
 * @param {number} status  — HTTP status
 * @param {string} message — error message
 * @param {object} [details] — validation errors or extra context
 */
function sendError(res, status, message, details = null) {
  const body = { success: false, error: message };
  if (details) body.details = details;
  return res.status(status).json(body);
}

module.exports = { sendSuccess, sendError };
