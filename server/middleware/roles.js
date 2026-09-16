/**
 * Role-based access control middleware.
 * Usage: requireRole('admin', 'coordinator')
 */
const requireRole = (...roles) => (req, res, next) => {
  const allowed = roles.flat();
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (!allowed.includes(req.user.role)) {
    return res.status(403).json({ error: 'You do not have permission to access this resource.' });
  }
  next();
};

module.exports = { requireRole };
