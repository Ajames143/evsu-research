/**
 * Sentry initialisation for the React client.
 *
 * Import this module at the very top of main.jsx — before React mounts —
 * so Sentry can wrap the render and catch errors that happen during hydration.
 *
 * Required env var (optional — Sentry is a no-op when unset):
 *   VITE_SENTRY_DSN      – DSN from sentry.io → Project → Settings → SDK Setup
 *
 * Optional:
 *   VITE_SENTRY_ENV      – environment tag (default: VITE env or 'production')
 *   VITE_SENTRY_TRACES   – traces sample rate 0–1 (default 0.05 = 5%)
 *   VITE_SENTRY_REPLAYS  – session replay sample rate 0–1 (default 0)
 */
import * as Sentry from '@sentry/react';

const DSN = import.meta.env.VITE_SENTRY_DSN;

if (DSN) {
  Sentry.init({
    dsn: DSN,
    environment: import.meta.env.VITE_SENTRY_ENV || import.meta.env.MODE || 'production',

    // Performance: capture a fraction of page loads as distributed traces.
    tracesSampleRate: parseFloat(import.meta.env.VITE_SENTRY_TRACES ?? '0.05'),

    // Session Replay: record sessions that contain an error.
    // Set VITE_SENTRY_REPLAYS=0.1 to also capture 10% of all sessions.
    replaysSessionSampleRate: parseFloat(import.meta.env.VITE_SENTRY_REPLAYS ?? '0'),
    replaysOnErrorSampleRate: 1.0,

    integrations: [
      Sentry.browserTracingIntegration(),
      Sentry.replayIntegration({
        // Mask all text and block all media by default for FERPA compliance.
        maskAllText: true,
        blockAllMedia: true,
      }),
    ],
  });
}

export default Sentry;
