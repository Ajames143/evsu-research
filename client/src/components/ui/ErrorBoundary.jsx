import { Component } from 'react';
import { Link } from 'react-router-dom';
import * as Sentry from '@sentry/react';

/**
 * React Error Boundary — catches render errors and displays a friendly fallback.
 * Prevents blank-screen crashes across the entire application.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('[ErrorBoundary] Uncaught error:', error, errorInfo);
    Sentry.captureException(error, { contexts: { react: errorInfo } });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          display: 'flex', flexDirection: 'column', alignItems: 'center',
          justifyContent: 'center', minHeight: '60vh', padding: 'var(--space-8)',
          textAlign: 'center',
        }}>
          <div style={{
            width: 72, height: 72, borderRadius: '50%',
            background: 'var(--color-danger-light)', display: 'flex',
            alignItems: 'center', justifyContent: 'center', marginBottom: 'var(--space-5)',
          }}>
            <i className="fas fa-exclamation-triangle" style={{ fontSize: '2rem', color: 'var(--color-danger)' }} />
          </div>
          <h2 style={{ margin: '0 0 var(--space-3)', fontSize: 'var(--text-xl)', fontWeight: 700, color: 'var(--text-primary)' }}>
            Something went wrong
          </h2>
          <p style={{ margin: '0 0 var(--space-5)', color: 'var(--text-muted)', maxWidth: 400, fontSize: 'var(--text-sm)' }}>
            An unexpected error occurred. Please try refreshing the page. If the issue persists, contact your system administrator.
          </p>
          {process.env.NODE_ENV !== 'production' && this.state.error && (
            <pre style={{
              background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 8,
              padding: 'var(--space-4)', fontSize: 'var(--text-xs)', color: '#991B1B',
              maxWidth: 600, overflow: 'auto', textAlign: 'left', marginBottom: 'var(--space-5)',
            }}>
              {this.state.error.toString()}
            </pre>
          )}
          <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
            <button className="btn btn--primary" onClick={() => window.location.reload()}>
              <i className="fas fa-redo" /> Refresh Page
            </button>
            <Link to="/dashboard" className="btn btn--ghost" onClick={() => this.setState({ hasError: false, error: null })}>
              <i className="fas fa-home" /> Go to Dashboard
            </Link>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
