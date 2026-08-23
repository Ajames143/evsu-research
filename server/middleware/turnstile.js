const { logger } = require('../utils/logger');

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

// Cloudflare's public "always passes" test pair. Used as the default so the
// widget renders and validates on localhost without a dashboard account —
// real keys must be set in .env for staging/production.
const TEST_SITE_KEY   = '1x00000000000000000000AA';
const TEST_SECRET_KEY = '1x0000000000000000000000000000000AA';

function turnstileConfig() {
  return {
    enabled:   String(process.env.TURNSTILE_ENABLED).toLowerCase() === 'true',
    siteKey:   process.env.TURNSTILE_SITE_KEY   || TEST_SITE_KEY,
    secretKey: process.env.TURNSTILE_SECRET_KEY || TEST_SECRET_KEY,
  };
}

// ── POST /api/auth/login (and friends) — human verification ───────────────────
// No-ops when TURNSTILE_ENABLED is not "true", so existing setups and tests are
// unaffected until the keys are configured.
async function verifyTurnstile(req, res, next) {
  const { enabled, secretKey } = turnstileConfig();
  if (!enabled) return next();

  const token = req.body?.captchaToken;
  if (!token) {
    return res.status(400).json({ error: 'Please complete the human verification check.' });
  }

  try {
    const params = new URLSearchParams({
      secret:   secretKey,
      response: token,
      remoteip: req.ip,
    });
    const resp = await fetch(VERIFY_URL, {
      method:  'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body:    params,
      signal:  AbortSignal.timeout(8000),
    });
    const data = await resp.json();

    if (!data.success) {
      logger.warn('Turnstile verification rejected', {
        ip: req.ip,
        codes: data['error-codes'],
      });
      return res.status(403).json({
        error: 'Human verification failed. Please try again.',
      });
    }
    return next();
  } catch (err) {
    // Fail closed — a bot check that opens on error is not a bot check.
    logger.error('Turnstile verification unreachable', { ip: req.ip, error: err.message });
    return res.status(503).json({
      error: 'Human verification is temporarily unavailable. Please try again shortly.',
    });
  }
}

module.exports = { verifyTurnstile, turnstileConfig, TEST_SITE_KEY, TEST_SECRET_KEY };
