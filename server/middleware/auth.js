const jwt = require('jsonwebtoken');

/**
 * Middleware — verifies JWT from httpOnly cookie or Authorization header.
 * Attaches decoded user payload to req.user.
 */
const verifyToken = (req, res, next) => {
  const token =
    req.cookies?.token ||
    (req.headers.authorization?.startsWith('Bearer ')
      ? req.headers.authorization.slice(7)
      : null);

  if (!token) {
    return res.status(401).json({ error: 'Authentication required.' });
  }

  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired session. Please log in again.' });
  }
};

/** Alias used by routes that import `authenticate` */
const authenticate = verifyToken;

/**
 * Role-guard factory.
 * Usage: router.post('/', requireRole('admin'), handler)
 * Accepts a single role string or an array of allowed roles.
 */
const requireRole = (...roles) => (req, res, next) => {
  const allowed = roles.flat();
  if (!req.user || !allowed.includes(req.user.role)) {
    return res.status(403).json({ error: 'Forbidden: insufficient permissions.' });
  }
  next();
};

module.exports = { verifyToken, authenticate, requireRole };
