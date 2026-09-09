import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { authApi } from '../api/authApi';

function PasswordStrength({ password }) {
  if (!password) return null;
  const score = [
    password.length >= 8,
    /[A-Z]/.test(password),
    /[a-z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;
  const labels = ['', 'Very Weak', 'Weak', 'Fair', 'Strong', 'Very Strong'];
  const colors = ['', '#EF4444', '#F97316', '#F59E0B', '#10B981', '#059669'];
  return (
    <div style={{ marginTop: 8 }}>
      <div style={{ display: 'flex', gap: 4 }}>
        {[1, 2, 3, 4, 5].map(i => (
          <div key={i} style={{
            height: 4, flex: 1, borderRadius: 9999,
            background: i <= score ? colors[score] : 'var(--border-color)',
            transition: 'background 0.2s',
          }} />
        ))}
      </div>
      <p style={{ fontSize: '0.72rem', color: colors[score] || 'var(--text-muted)', marginTop: 4, fontWeight: 500 }}>
        {labels[score]}
      </p>
    </div>
  );
}

export default function ResetPassword() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const token = params.get('token') || '';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    document.title = 'Reset Password | EVSU RMEIMS';
    if (!token) setError('Missing or invalid reset token. Please request a new link.');
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password !== confirm) { setError('Passwords do not match.'); return; }
    setLoading(true);
    try {
      await authApi.resetPassword(token, password);
      setDone(true);
      setTimeout(() => navigate('/login'), 3000);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to reset password. The link may have expired.');
    } finally { setLoading(false); }
  };

  return (
    <div className="auth-layout">
      <div style={{ position: 'absolute', top: '1.25rem', left: '1.5rem', zIndex: 10 }}>
        <Link to="/login" className="auth-back-btn">
          <i className="fas fa-arrow-left" /> Back to Login
        </Link>
      </div>

      <div className="auth-card">
        <div className="auth-card__header">
          <div className="auth-card__seals">
            <img src="/evsu-logo.png" alt="EVSU Crest" className="auth-card__seal" />
            <div className="auth-card__seal-divider" />
            <img src="/rmeims-logo3.png" alt="RMEIMS Emblem" className="auth-card__seal" />
          </div>
          <div className="auth-card__institution">EASTERN VISAYAS STATE UNIVERSITY</div>
          <h1 className="auth-card__title">Reset Password</h1>
          <p className="auth-card__description">Enter your new password below.</p>
        </div>

        {error && (
          <div className="alert alert--danger" style={{ marginBottom: 'var(--space-5)' }}>
            <span className="alert__icon"><i className="fas fa-exclamation-circle" /></span>
            <div className="alert__content">{error}</div>
          </div>
        )}

        {done ? (
          <div className="alert alert--success" style={{ marginBottom: 'var(--space-5)' }}>
            <span className="alert__icon"><i className="fas fa-check-circle" /></span>
            <div className="alert__content">
              Password updated! Redirecting to login...
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="rp-password">
                New Password <span className="required">*</span>
              </label>
              <div className="form-input-wrapper">
                <i className="fas fa-lock form-input-icon" />
                <input
                  id="rp-password"
                  type={showPw ? 'text' : 'password'}
                  className="form-input form-input--with-icon"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  required
                  placeholder="Min. 8 characters"
                  autoComplete="new-password"
                  style={{ paddingRight: '2.75rem' }}
                />
                <button
                  type="button"
                  className="form-input-action"
                  onClick={() => setShowPw(s => !s)}
                  tabIndex={-1}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  <i className={`fas ${showPw ? 'fa-eye-slash' : 'fa-eye'}`} />
                </button>
              </div>
              <PasswordStrength password={password} />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="rp-confirm">
                Confirm Password <span className="required">*</span>
              </label>
              <div className="form-input-wrapper">
                <i className="fas fa-lock form-input-icon" />
                <input
                  id="rp-confirm"
                  type={showPw ? 'text' : 'password'}
                  className="form-input form-input--with-icon"
                  value={confirm}
                  onChange={e => setConfirm(e.target.value)}
                  required
                  placeholder="Repeat new password"
                  autoComplete="new-password"
                />
              </div>
              {confirm && password !== confirm && (
                <p style={{ fontSize: '0.72rem', color: 'var(--color-danger)', marginTop: 4 }}>
                  <i className="fas fa-times-circle" /> Passwords don't match
                </p>
              )}
              {confirm && password === confirm && (
                <p style={{ fontSize: '0.72rem', color: 'var(--color-success)', marginTop: 4 }}>
                  <i className="fas fa-check-circle" /> Passwords match
                </p>
              )}
            </div>

            <div className="alert alert--info" style={{ marginBottom: 'var(--space-5)', fontSize: 'var(--text-sm)' }}>
              <i className="fas fa-shield-alt" /> Password must be at least 8 characters with uppercase, lowercase, and a number.
            </div>

            <button
              type="submit"
              className="btn btn--primary btn--full btn--lg"
              disabled={loading || !token}
              style={{ marginTop: 'var(--space-2)' }}
            >
              {loading
                ? <><div className="spinner" style={{ width: 18, height: 18, borderWidth: 2, marginRight: 'var(--space-2)' }} /> Updating...</>
                : <><i className="fas fa-key" /> Set New Password</>
              }
            </button>
          </form>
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
