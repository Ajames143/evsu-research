/**
 * HTTP cache-control headers middleware.
 *
 * Applies appropriate Cache-Control headers to API responses based on the
 * request method and route characteristics:
 *
 *  - GET /api/... (read-only)  → no-store (responses are user/role scoped)
 *  - Mutating methods          → no-store (never cached)
 *  - Auth & sensitive routes   → no-store always
 *
 * These headers let browsers and CDNs cache safe, idempotent GET responses
 * at the edge and in the browser, while ensuring mutations are never cached.
 */

const NO_STORE   = 'no-store';

/**
 * Middleware: attach Cache-Control to every response.
 * Call early — before routes — so the header is always set.
 */
function cacheHeaders(req, res, next) {
  const method = req.method;
  const path   = req.path;

  // API responses can contain user, role, organization, or account-specific
  // data. A later account switch must never receive a previous user's cached
  // response, so keep the API out of browser, proxy, and CDN caches.
  if (path.startsWith('/api/')) res.setHeader('Cache-Control', NO_STORE);
  next();
}

module.exports = { cacheHeaders };
