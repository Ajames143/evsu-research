const notificationService = require('../services/notificationService');
const cache = require('../utils/cache');

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * After a successful write, tell every signed-in client that this kind of
 * record changed, so open pages on other accounts refresh by themselves
 * (Verification, Research Output, Publications, ...).
 *
 * The signal names only the kind of record, never its content: each client
 * re-fetches through the API with its own permissions. Mounted per route
 * group in index.js, so every write path (forms, imports, Verify All, the
 * Research Output menu) is covered without each service having to remember.
 *
 * @param {string} entity e.g. 'publication', 'verification', 'research'
 */
function liveChanges(entity) {
  return (req, res, next) => {
    if (WRITE_METHODS.has(req.method)) {
      res.on('finish', () => {
        if (res.statusCode >= 400) return;
        // Drop the cached dashboard figures first, so the re-fetch the signal
        // triggers sees this write instead of a copy up to a minute old.
        cache.flush('dashboard:');
        notificationService.emitDataChanged(entity);
      });
    }
    next();
  };
}

module.exports = { liveChanges };
