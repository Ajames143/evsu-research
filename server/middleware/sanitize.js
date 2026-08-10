const xss = require('xss');

/**
 * XSS sanitization options — strip all HTML tags by default.
 * Allows no tags at all for general text fields.
 */
const xssOptions = {
  whiteList: {},          // No tags allowed
  stripIgnoreTag: true,   // Strip tags not in whitelist
  stripIgnoreTagBody: ['script', 'style'],
};

/**
 * Recursively sanitize all string values in an object.
 */
function sanitizeValue(value) {
  if (typeof value === 'string') {
    return xss(value.trim(), xssOptions);
  }
  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }
  if (value && typeof value === 'object') {
    return sanitizeObject(value);
  }
  return value;
}

function sanitizeObject(obj) {
  const clean = {};
  for (const [key, val] of Object.entries(obj)) {
    // Skip password fields — don't alter them
    if (key.toLowerCase().includes('password')) {
      clean[key] = val;
    } else {
      clean[key] = sanitizeValue(val);
    }
  }
  return clean;
}

/**
 * Express middleware — sanitizes req.body, req.query, and req.params.
 */
const sanitizeInput = (req, _res, next) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeObject(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeObject(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeObject(req.params);
  }
  next();
};

module.exports = { sanitizeInput };
