/**
 * Sentry initialisation for the API server.
 *
 * Call this module FIRST — before any other require() in index.js — so that
 * Sentry can instrument Express, mysql2, and built-in http automatically.
 *
 * Required env vars (all optional — Sentry is a no-op when SENTRY_DSN is unset):
 *   SENTRY_DSN       – project DSN from sentry.io → Project → Settings → SDK Setup
 *   SENTRY_ENV       – environment tag (defaults to NODE_ENV)
 *   SENTRY_TRACES    – traces sample rate 0–1 (default 0.1 = 10%)
 */
const Sentry = require('@sentry/node');

const DSN = process.env.SENTRY_DSN;

if (DSN && process.env.NODE_ENV !== 'test') {
  Sentry.init({
    dsn: DSN,
    environment: process.env.SENTRY_ENV || process.env.NODE_ENV || 'production',
    tracesSampleRate: parseFloat(process.env.SENTRY_TRACES ?? '0.1'),
    // Automatically capture unhandled promise rejections & uncaught exceptions.
    // Also instruments http, mysql2, express request tracing, and more.
  });
  console.log(`✅ Sentry initialised (env: ${process.env.SENTRY_ENV || process.env.NODE_ENV})`);
}

module.exports = Sentry;
