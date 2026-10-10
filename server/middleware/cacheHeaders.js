/**
 * HTTP cache-control headers middleware.
 *
 * Applies appropriate Cache-Control headers to API responses based on the
 * request method and route characteristics:
 *
 *  - GET /api/... (read-only)  → short public or private cache
 *  - Mutating methods          → no-store (never cached)
 *  - Auth & sensitive routes   → no-store always
 *
 * These headers let browsers and CDNs cache safe, idempotent GET responses
 * at the edge and in the browser, while ensuring mutations are never cached.
 */

/** Routes that must never be cached regardless of method. */
const NEVER_CACHE_PREFIXES = [
  '/api/auth/',
  '/api/users/',
  '/api/notifications/',
  '/api/chat/',
];

/** Read-only routes that are safe to cache in the browser for a short time. */
const SHORT_CACHE_PREFIXES = [
  '/api/form-options',
  '/api/categories',
  '/api/settings',
  '/api/site-settings',
  '/api/reports',
  '/api/dashboard',
];

const NO_STORE   = 'no-store';
const SHORT_TTL  = 'private, max-age=60';         // 1 minute — user-specific reads
const PUBLIC_TTL = 'public, max-age=300, stale-while-revalidate=60'; // 5 min — config/lists

/**
 * Middleware: attach Cache-Control to every response.
 * Call early — before routes — so the header is always set.
 */
function cacheHeaders(req, res, next) {
  const method = req.method;
  const path   = req.path;

  // Mutations are never cacheable
  if (method !== 'GET' && method !== 'HEAD') {
    res.setHeader('Cache-Control', NO_STORE);
    return next();
  }

  // Sensitive routes: never cache even GET
  if (NEVER_CACHE_PREFIXES.some(p => path.startsWith(p))) {
    res.setHeader('Cache-Control', NO_STORE);
    return next();
  }

  // Mostly-static config / option lists — public for a few minutes
  if (SHORT_CACHE_PREFIXES.some(p => path.startsWith(p))) {
    res.setHeader('Cache-Control', PUBLIC_TTL);
    return next();
  }

  // All other API GETs — short private cache (user-specific data)
  res.setHeader('Cache-Control', SHORT_TTL);
  next();
}

module.exports = { cacheHeaders };
