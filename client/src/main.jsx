// Sentry MUST be imported before React so it can instrument the app.
import './utils/sentry.js';
import * as Sentry from '@sentry/react';
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {/* Sentry.ErrorBoundary catches React render errors and sends them to Sentry.
        It falls back to a minimal message so the page doesn't go fully blank.
        When VITE_SENTRY_DSN is unset, Sentry is a no-op but the boundary still
        works as a standard React error boundary. */}
    <Sentry.ErrorBoundary
      fallback={({ error, resetError }) => (
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center',
          justifyContent: 'center', minHeight: '100vh', gap: 16,
          fontFamily: 'system-ui, sans-serif', padding: 24,
        }}>
          <h2 style={{ margin: 0, color: '#dc2626' }}>Something went wrong</h2>
          <p style={{ margin: 0, color: '#6b7280', maxWidth: 400, textAlign: 'center' }}>
            An unexpected error occurred. Our team has been notified.
          </p>
          <code style={{
            background: '#f1f5f9', padding: '8px 12px', borderRadius: 6,
            fontSize: '0.8rem', color: '#374151', maxWidth: 600, wordBreak: 'break-all',
          }}>
            {String(error?.message || error)}
          </code>
          <button
            onClick={resetError}
            style={{
              padding: '8px 20px', borderRadius: 6, border: 'none',
              background: '#3b82f6', color: '#fff', cursor: 'pointer', fontWeight: 600,
            }}
          >
            Try again
          </button>
        </div>
      )}
    >
      <App />
    </Sentry.ErrorBoundary>
  </React.StrictMode>
);
