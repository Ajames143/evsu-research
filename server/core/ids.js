const { BadRequestError } = require('./AppError');

/** Parse a value that should be a positive integer id. Returns null if it isn't. */
function parsePositiveInt(raw) {
  const parsed = parseInt(raw, 10);
  if (Number.isNaN(parsed) || parsed <= 0 || String(parsed) !== String(raw).trim()) return null;
  return parsed;
}

/**
 * Parse a route/query value that must be a positive integer id.
 *
 * Throws BadRequestError rather than writing a response, so it can be called
 * from any layer. `utils/parseId.js` remains for the older call sites that
 * expect the send-a-400-and-return-null contract.
 *
 * @param {*} raw
 * @param {string} [label] — used in the default message
 * @param {string|{message?: string, bare?: boolean}} [options]
 *   a replacement message, or `{ message, bare }`. `bare` renders the error as
 *   `{ error }` even inside an envelope router, matching what parseId did.
 */
function toId(raw, label = 'id', options = {}) {
  const { message, bare } = typeof options === 'string' ? { message: options } : options;

  const parsed = parsePositiveInt(raw);
  if (parsed === null) {
    const error = new BadRequestError(message || `Invalid ${label}: must be a positive integer.`);
    if (bare) error.bare = true;
    throw error;
  }
  return parsed;
}

/**
 * The looser id parse some endpoints have always used: `parseInt` semantics,
 * so a trailing suffix is ignored rather than rejected. Kept distinct from
 * toId() so the difference is a choice rather than an accident.
 */
function toLooseId(raw, message) {
  const id = parseInt(raw, 10);
  if (!Number.isInteger(id) || id < 1) throw new BadRequestError(message);
  return id;
}

/** Coerce a list of raw values into unique positive integer ids. */
function toIdList(raw, label = 'id') {
  const values = Array.isArray(raw) ? raw : [];
  return [...new Set(values.map(v => toId(v, label)))];
}

module.exports = { parsePositiveInt, toId, toLooseId, toIdList };
