/**
 * Lightweight in-process TTL cache.
 *
 * Backed by a plain Map — no Redis dependency. Intended for short-lived
 * server-side memoisation of expensive read-only DB queries (dashboard
 * analytics, report aggregates, option lists) where stale-for-a-minute
 * is acceptable and the data fits comfortably in memory.
 *
 * For session state, distributed locks, or data that MUST be invalidated
 * across multiple server instances, use Redis instead.
 *
 * Usage:
 *   const cache = require('../utils/cache');
 *
 *   // Read-through helper (recommended)
 *   const data = await cache.getOrSet('my:key', 60, () => db.expensiveQuery());
 *
 *   // Manual
 *   cache.set('my:key', value, ttlSeconds);
 *   cache.get('my:key');   // → value | null
 *   cache.del('my:key');
 *   cache.flush('my:');    // delete all keys starting with prefix
 */

const store = new Map(); // key → { value, expiresAt }

/** @returns {*|null} cached value, or null if missing/expired */
function get(key) {
  const entry = store.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) { store.delete(key); return null; }
  return entry.value;
}

/**
 * Store a value.
 * @param {string} key
 * @param {*}      value
 * @param {number} ttl   - seconds
 */
function set(key, value, ttl = 60) {
  store.set(key, { value, expiresAt: Date.now() + ttl * 1000 });
}

/** Remove a single key. */
function del(key) { store.delete(key); }

/**
 * Remove all keys whose names start with `prefix`.
 * Use to invalidate a whole namespace on write (e.g. flush('dashboard:'))
 */
function flush(prefix) {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}

/**
 * Read-through helper.
 * Returns the cached value if fresh; otherwise calls `fn`, stores the
 * result for `ttl` seconds, and returns it.
 *
 * @param {string}          key
 * @param {number}          ttl   - cache lifetime in seconds
 * @param {() => Promise<*>} fn   - async producer function
 */
async function getOrSet(key, ttl, fn) {
  const cached = get(key);
  if (cached !== null) return cached;
  const value = await fn();
  set(key, value, ttl);
  return value;
}

/** Current number of entries (including stale ones not yet evicted). */
function size() { return store.size; }

// ── Periodic cleanup ──────────────────────────────────────────────────────────
// Sweep expired entries every 5 minutes so the Map doesn't grow unbounded
// in a long-running process.
if (process.env.NODE_ENV !== 'test') {
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of store.entries()) {
      if (now > entry.expiresAt) store.delete(key);
    }
  }, 5 * 60 * 1000).unref(); // .unref() so this never prevents process exit
}

module.exports = { get, set, del, flush, getOrSet, size };
