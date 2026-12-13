const { URL } = require('url');

function isHttpUrl(value, requireHttps = false) {
  try {
    const parsed = new URL(value);
    return requireHttps ? parsed.protocol === 'https:' : ['http:', 'https:'].includes(parsed.protocol);
  } catch {
    return false;
  }
}

/** Fail fast rather than serving traffic with insecure or incomplete production settings. */
function validateProductionEnv(env = process.env) {
  if (env.NODE_ENV !== 'production') return;

  // Electron uses production optimizations but serves only a loopback origin;
  // deployment-only requirements such as public HTTPS and Turnstile do not
  // apply to that explicitly identified runtime.
  if (env.DEPLOYMENT_TARGET === 'desktop') {
    const secret = String(env.JWT_SECRET || '');
    if (secret.length < 32 || /change[_ -]?me|example|secret[_ -]?key/i.test(secret)) {
      throw new Error('Invalid desktop configuration:\n- JWT_SECRET must be a non-placeholder secret of at least 32 characters');
    }
    return;
  }

  const errors = [];
  const required = ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_SECRET', 'CLIENT_URL', 'APP_URL'];
  for (const key of required) {
    if (!String(env[key] || '').trim()) errors.push(`${key} is required`);
  }

  const secret = String(env.JWT_SECRET || '');
  if (secret.length < 32 || /change[_ -]?me|example|secret[_ -]?key/i.test(secret)) {
    errors.push('JWT_SECRET must be a non-placeholder secret of at least 32 characters');
  }
  if (String(env.DB_USER || '').toLowerCase() === 'root') {
    errors.push('DB_USER must be a dedicated application account, not root');
  }
  if (env.CLIENT_URL && !isHttpUrl(env.CLIENT_URL, true)) errors.push('CLIENT_URL must be a valid HTTPS URL');
  if (env.APP_URL && !isHttpUrl(env.APP_URL, true)) errors.push('APP_URL must be a valid HTTPS URL');

  if (String(env.EMAIL_ENABLED).toLowerCase() !== 'true') {
    errors.push('EMAIL_ENABLED must be true because self-registration requires email verification');
  } else {
    for (const key of ['SMTP_HOST', 'SMTP_USER', 'SMTP_PASS', 'EMAIL_FROM']) {
      if (!String(env[key] || '').trim()) errors.push(`${key} is required when email is enabled`);
    }
  }

  if (String(env.TURNSTILE_ENABLED).toLowerCase() !== 'true') {
    errors.push('TURNSTILE_ENABLED must be true in production');
  } else {
    for (const key of ['TURNSTILE_SITE_KEY', 'TURNSTILE_SECRET_KEY']) {
      if (!String(env[key] || '').trim()) errors.push(`${key} is required when Turnstile is enabled`);
    }
  }

  if (!String(env.ALLOWED_EMAIL_DOMAINS || '').trim()) {
    errors.push('ALLOWED_EMAIL_DOMAINS is required for production self-registration');
  }

  if (errors.length) {
    throw new Error(`Invalid production configuration:\n- ${errors.join('\n- ')}`);
  }
}

module.exports = { validateProductionEnv, isHttpUrl };
