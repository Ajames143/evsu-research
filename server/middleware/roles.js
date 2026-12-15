const { canFileResearch } = require('../domain/researchFiling');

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

/**
 * Faculty, or an admin or coordinator with a faculty profile (domain/researchFiling.js).
 * Guards the routes that start, save and submit a research draft.
 */
const requireResearchFiler = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Authentication required.' });
  }
  if (!canFileResearch(req.user)) {
    return res.status(403).json({ error: 'You do not have permission to access this resource.' });
  }
  next();
};

module.exports = { requireRole, requireResearchFiler };
