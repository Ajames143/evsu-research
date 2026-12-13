/**
 * Session and JWT configuration.
 *
 * Provides centralized session cookie settings and duration parsing so that
 * cookies expire in lockstep with the JWT token, preventing stale sessions from
 * persisting overnight.
 */

function parseDurationToMs(val, defaultMs = 8 * 60 * 60 * 1000) {
  if (!val) return defaultMs;
  if (typeof val === 'number') return val;
  const match = String(val).trim().match(/^(\d+)\s*(ms|s|m|h|d|w)?$/i);
  if (!match) return defaultMs;
  const num = parseInt(match[1], 10);
  const unit = (match[2] || 'ms').toLowerCase();
  switch (unit) {
    case 'ms': return num;
    case 's':  return num * 1000;
    case 'm':  return num * 60 * 1000;
    case 'h':  return num * 60 * 60 * 1000;
    case 'd':  return num * 24 * 60 * 60 * 1000;
    case 'w':  return num * 7 * 24 * 60 * 60 * 1000;
    default:   return defaultMs;
  }
}

const getJwtExpiresIn = () => process.env.JWT_EXPIRES_IN || '8h';

const getSessionCookieOptions = () => ({
  httpOnly: true,
  // Electron serves the API on a local http://127.0.0.1 origin even though
  // its server runs with NODE_ENV=production. Keep production web cookies
  // secure while allowing the desktop loopback session to function.
  secure:   process.env.SESSION_COOKIE_SECURE !== undefined
    ? process.env.SESSION_COOKIE_SECURE === 'true'
    : process.env.NODE_ENV === 'production' && process.env.DEPLOYMENT_TARGET !== 'desktop',
  sameSite: 'lax',
  maxAge:   parseDurationToMs(getJwtExpiresIn()),
});

module.exports = {
  getJwtExpiresIn,
  getSessionCookieOptions,
  parseDurationToMs,
};
