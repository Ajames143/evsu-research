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
  secure:   process.env.NODE_ENV === 'production',
  sameSite: 'lax',
  maxAge:   parseDurationToMs(getJwtExpiresIn()),
});

module.exports = {
  getJwtExpiresIn,
  getSessionCookieOptions,
  parseDurationToMs,
};
