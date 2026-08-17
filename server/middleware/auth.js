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

// requireRole lives in ./roles.js — re-exported here so routes that already
// import it from this file don't need to change. (Previously this file had
// its own separate implementation with a subtly different unauthenticated-
// request status code; now there's exactly one.)
const { requireRole } = require('./roles');

module.exports = { verifyToken, authenticate, requireRole };
