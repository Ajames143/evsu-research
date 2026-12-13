const { validateProductionEnv, isHttpUrl } = require('../config/env');

const valid = {
  NODE_ENV: 'production',
  DB_HOST: 'mysql.internal',
  DB_USER: 'rmeims',
  DB_PASSWORD: 'database-password',
  DB_NAME: 'EVSU_RMEIMS_DB',
  JWT_SECRET: 'a'.repeat(64),
  CLIENT_URL: 'https://research.example.edu',
  APP_URL: 'https://research.example.edu',
  EMAIL_ENABLED: 'true',
  SMTP_HOST: 'smtp.example.edu',
  SMTP_USER: 'research@example.edu',
  SMTP_PASS: 'smtp-password',
  EMAIL_FROM: 'Research <research@example.edu>',
  TURNSTILE_ENABLED: 'true',
  TURNSTILE_SITE_KEY: 'site-key',
  TURNSTILE_SECRET_KEY: 'private-key',
  ALLOWED_EMAIL_DOMAINS: 'example.edu',
};

describe('production environment validation', () => {
  it('does nothing outside production', () => {
    expect(() => validateProductionEnv({ NODE_ENV: 'test' })).not.toThrow();
  });

  it('allows the explicit loopback-only desktop runtime with a strong session secret', () => {
    expect(() => validateProductionEnv({
      NODE_ENV: 'production',
      DEPLOYMENT_TARGET: 'desktop',
      JWT_SECRET: 'd'.repeat(64),
    })).not.toThrow();
  });

  it('accepts a complete production configuration', () => {
    expect(() => validateProductionEnv(valid)).not.toThrow();
  });

  it('rejects placeholder credentials and disabled safeguards', () => {
    expect(() => validateProductionEnv({
      ...valid,
      DB_USER: 'root',
      DB_PASSWORD: '',
      JWT_SECRET: 'CHANGE_ME_secret_key',
      CLIENT_URL: 'http://example.edu',
      EMAIL_ENABLED: 'false',
      TURNSTILE_ENABLED: 'false',
    })).toThrow(/DB_PASSWORD is required[\s\S]*JWT_SECRET[\s\S]*DB_USER[\s\S]*CLIENT_URL[\s\S]*EMAIL_ENABLED[\s\S]*TURNSTILE_ENABLED/);
  });

  it('requires dependent credentials for enabled integrations', () => {
    expect(() => validateProductionEnv({ ...valid, SMTP_PASS: '', TURNSTILE_SECRET_KEY: '' }))
      .toThrow(/SMTP_PASS[\s\S]*TURNSTILE_SECRET_KEY/);
  });
});

describe('isHttpUrl', () => {
  it('requires HTTPS when requested', () => {
    expect(isHttpUrl('https://example.edu', true)).toBe(true);
    expect(isHttpUrl('http://example.edu', true)).toBe(false);
    expect(isHttpUrl('javascript:alert(1)', false)).toBe(false);
  });
});
