const { BadRequestError } = require('../core/AppError');

/** Normalize a user-supplied external URL and reject executable/unsafe schemes. */
function safeExternalUrl(value, field = 'URL', { maxLength = 500 } = {}) {
  if (value === undefined) return undefined;
  if (value === null || String(value).trim() === '') return null;

  const normalized = String(value).trim();
  if (normalized.length > maxLength) {
    throw new BadRequestError(`${field} must be ${maxLength} characters or less.`);
  }

  let parsed;
  try { parsed = new URL(normalized); } catch {
    throw new BadRequestError(`${field} must be a valid web address.`);
  }
  if (!['https:', 'http:'].includes(parsed.protocol)) {
    throw new BadRequestError(`${field} must use http or https.`);
  }
  return parsed.toString();
}

module.exports = { safeExternalUrl };
