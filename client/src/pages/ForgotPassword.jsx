import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { authApi } from '../api/authApi';
import TurnstileWidget, { resetTurnstile } from '../components/ui/TurnstileWidget.jsx';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [captcha, setCaptcha] = useState({ enabled: false, siteKey: null });
  const [captchaToken, setCaptchaToken] = useState('');

  useEffect(() => {
    authApi.captchaConfig()
      .then(res => setCaptcha(res.data))
      .catch(() => setCaptcha({ enabled: false, siteKey: null }));
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (captcha.enabled && !captchaToken) {
      setError('Please complete the human verification check.');
      return;
    }
    setError('');
    setLoading(true);
    try {
      await authApi.forgotPassword(email, captchaToken);
      setSent(true);
    } catch (err) {
      setError(err.response?.data?.error || 'Something went wrong. Please try again.');
      if (captcha.enabled) { setCaptchaToken(''); resetTurnstile(); }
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
          <h1 className="auth-card__title">Forgot Password</h1>
          <p className="auth-card__description">
            Enter your registered email and we'll send you a reset link.
          </p>
        </div>

        {error && (
          <div className="alert alert--danger" style={{ marginBottom: 'var(--space-5)' }}>
            <span className="alert__icon"><i className="fas fa-exclamation-circle" /></span>
            <div className="alert__content">{error}</div>
            <button type="button" className="alert__close" aria-label="Dismiss message" onClick={() => setError('')}><i className="fas fa-times" /></button>
          </div>
        )}

        {sent ? (
          <div className="alert alert--success" style={{ marginBottom: 'var(--space-5)' }}>
            <span className="alert__icon"><i className="fas fa-check-circle" /></span>
            <div className="alert__content">
              If that email is registered, a reset link has been sent. Check your inbox (and spam folder).
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="fp-email">
                Email Address <span className="required">*</span>
              </label>
              <div className="form-input-wrapper">
                <i className="fas fa-envelope form-input-icon" />
                <input
                  id="fp-email"
                  type="email"
                  className="form-input form-input--with-icon"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                  placeholder="you@evsu.edu.ph"
                  autoFocus
                  autoComplete="email"
                />
              </div>
            </div>

            {captcha.enabled && (
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 'var(--space-4)' }}>
                <TurnstileWidget siteKey={captcha.siteKey} onVerify={setCaptchaToken} onError={setError} />
              </div>
            )}

            <button
              type="submit"
              className="btn btn--primary btn--full btn--lg"
              disabled={loading || (captcha.enabled && !captchaToken)}
              style={{ marginTop: 'var(--space-2)' }}
            >
              {loading
                ? <><div className="spinner" style={{ width: 18, height: 18, borderWidth: 2, marginRight: 'var(--space-2)' }} /> Sending...</>
                : <><i className="fas fa-paper-plane" /> Send Reset Link</>
              }
            </button>
          </form>
        )}

        <p style={{ textAlign: 'center', marginTop: 'var(--space-5)', fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
          Remember your password?{' '}
          <Link to="/login" style={{ color: 'var(--color-primary)', fontWeight: 600 }}>Login here</Link>
        </p>

        <div className="auth-card__trust">
          <i className="fas fa-shield-halved" />
          <span>Official System • Data Privacy Act of 2012 Compliant</span>
        </div>
      </div>
    </div>
  );
}
