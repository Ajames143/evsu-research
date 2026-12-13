import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { authApi } from '../api/authApi';

/**
 * /verify-email?token=<hex>
 *
 * Reads the token from the query string, sends it to the server, and shows
 * a clear success or failure state. No redirect on success — the user clicks
 * "Go to Login" themselves so the flow is explicit.
 */
export default function VerifyEmail() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';

  const [status, setStatus] = useState('loading'); // 'loading' | 'success' | 'error'
  const [message, setMessage] = useState('');

  useEffect(() => {
    document.title = 'Verify Email | EVSU RMEIMS';

    if (!token) {
      setStatus('error');
      setMessage('No verification token found in the link. Please check your email and try again.');
      return;
    }

    // The token is single-use, but it still must not remain in browser
    // history or be sent as a referrer when the user navigates away.
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.hash}`);

    let cancelled = false;

    authApi.verifyEmail(token)
      .then(res => {
        if (!cancelled) {
          setStatus('success');
          setMessage(res.data?.message || 'Your email has been verified. You may now log in.');
        }
      })
      .catch(err => {
        if (!cancelled) {
          setStatus('error');
          setMessage(
            err.response?.data?.error ||
            'This verification link is invalid or has expired. Please register again or contact support.'
          );
        }
      });

    return () => { cancelled = true; };
  }, [token]);

  return (
    <div className="auth-layout">
      <div style={{ position: 'absolute', top: '1.25rem', left: '1.5rem', zIndex: 10 }}>
        <Link to="/landing" className="auth-back-btn">
          <i className="fas fa-arrow-left" /> Return to Portal
        </Link>
      </div>

      <div className="auth-card">

        {/* Header */}
        <div className="auth-card__header">
          <div className="auth-card__seals">
            <img src="/evsu-logo.png" alt="EVSU Crest" className="auth-card__seal" />
            <div className="auth-card__seal-divider" />
            <img src="/rmeims-logo3.png" alt="RMEIMS Emblem" className="auth-card__seal" />
          </div>
          <div className="auth-card__institution">EASTERN VISAYAS STATE UNIVERSITY</div>
          <h1 className="auth-card__title">Email Verification</h1>
          <p className="auth-card__description">
            Confirming your EVSU Research Portal account
          </p>
        </div>

        {/* Loading */}
        {status === 'loading' && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--space-4)', padding: 'var(--space-6) 0' }}>
            <div className="spinner" style={{ width: 40, height: 40, borderWidth: 3 }} />
            <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)' }}>
              Verifying your email address…
            </p>
          </div>
        )}

        {/* Success */}
        {status === 'success' && (
          <>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 'var(--space-4)',
                padding: 'var(--space-6) 0',
                textAlign: 'center',
              }}
            >
              {/* Icon badge */}
              <div style={{
                width: 72,
                height: 72,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 8px 24px rgba(16,185,129,0.35)',
                flexShrink: 0,
              }}>
                <i className="fas fa-check" style={{ fontSize: 30, color: '#fff' }} />
              </div>

              <div>
                <h2 style={{ margin: '0 0 var(--space-2)', color: 'var(--text-primary)', fontSize: 'var(--text-lg)', fontWeight: 700 }}>
                  Email verified!
                </h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)', margin: 0, lineHeight: 1.6 }}>
                  {message}
                </p>
              </div>
            </div>

            <Link
              to="/login"
              id="verify-email-login-btn"
              className="btn btn--primary btn--full btn--lg"
              style={{ marginTop: 'var(--space-2)' }}
            >
              <i className="fas fa-sign-in-alt" /> Go to Login
            </Link>
          </>
        )}

        {/* Error */}
        {status === 'error' && (
          <>
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 'var(--space-4)',
                padding: 'var(--space-6) 0',
                textAlign: 'center',
              }}
            >
              {/* Icon badge */}
              <div style={{
                width: 72,
                height: 72,
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #EF4444 0%, #DC2626 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 8px 24px rgba(239,68,68,0.35)',
                flexShrink: 0,
              }}>
                <i className="fas fa-times" style={{ fontSize: 30, color: '#fff' }} />
              </div>

              <div>
                <h2 style={{ margin: '0 0 var(--space-2)', color: 'var(--text-primary)', fontSize: 'var(--text-lg)', fontWeight: 700 }}>
                  Verification failed
                </h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)', margin: 0, lineHeight: 1.6 }}>
                  {message}
                </p>
              </div>
            </div>

            <Link
              to="/register"
              id="verify-email-retry-btn"
              className="btn btn--primary btn--full btn--lg"
            >
              <i className="fas fa-user-plus" /> Register Again
            </Link>
          </>
        )}

        <p style={{ textAlign: 'center', marginTop: 'var(--space-5)', fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
          <Link to="/login" style={{ color: 'var(--color-primary)', fontWeight: 600 }}>
            <i className="fas fa-arrow-left" /> Back to Login
          </Link>
        </p>

        <div className="auth-card__trust">
          <i className="fas fa-shield-halved" />
          <span>Official System • Data Privacy Act of 2012 Compliant</span>
        </div>
      </div>
    </div>
  );
}
