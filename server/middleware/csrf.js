const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Ordinary HTML forms cannot set this header. Cross-origin scripts need a
// successful CORS preflight, which the API grants only to its configured client.
function requireCsrfHeader(req, res, next) {
  if (req.get('X-CSRF-Protection') === '1') return next();
  return res.status(403).json({ error: 'Missing CSRF protection header.' });
}

function protectSessionWrites(req, res, next) {
  if (SAFE_METHODS.has(req.method) || !req.cookies?.token) return next();
  return requireCsrfHeader(req, res, next);
}

// Browsers send Origin on cross-origin WebSocket handshakes. Socket.IO's
// CORS middleware covers polling, so apply the origin check to handshakes too.
function socketOriginAllowed(headers, clientOrigin) {
  return !headers.origin || headers.origin === clientOrigin || headers['sec-fetch-site'] === 'same-origin';
}

module.exports = { requireCsrfHeader, protectSessionWrites, socketOriginAllowed };
