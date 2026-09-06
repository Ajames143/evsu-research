import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext.jsx';
import { authApi } from '../api/authApi';
import TurnstileWidget, { resetTurnstile } from '../components/ui/TurnstileWidget.jsx';

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [form, setF] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [captcha, setCaptcha] = useState({ enabled: false, siteKey: null });
  const [captchaToken, setCaptchaToken] = useState('');

  // Ask the server whether human verification is switched on for this deployment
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
    setError(''); setLoading(true);
    try {
      await login(form.email, form.password, captchaToken);
      // If the session expired mid-task, honour the ?return= param so the
      // user lands back where they were instead of the dashboard.
      const returnTo = searchParams.get('return');
      navigate(returnTo && returnTo.startsWith('/') ? returnTo : '/dashboard', { replace: true });
    } catch (err) {
      setError(err.response?.data?.error || 'Login failed. Please check your credentials.');
      // Turnstile tokens are single-use — issue a fresh one for the next attempt
      if (captcha.enabled) { setCaptchaToken(''); resetTurnstile(); }
    } finally { setLoading(false); }
  };

  return (
    <div className="auth-layout">
      <div className="auth-card">
        {/* Header */}
        <div className="auth-card__header">
          <img
            src="/rmeims-logo3.png"
            alt="EVSU Seal"
            className="auth-card__logo-img"
          />
          <h1 className="auth-card__title">Welcome Back</h1>
          <p className="auth-card__description">Login to your RMEIMS account</p>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="alert alert--danger" style={{ marginBottom: 'var(--space-5)' }}>
            <span className="alert__icon"><i className="fas fa-exclamation-circle" /></span>
            <div className="alert__content">{error}</div>
            <button className="alert__close" onClick={() => setError('')}><i className="fas fa-times" /></button>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label" htmlFor="login-email">
              Email Address <span className="required">*</span>
            </label>
            <div className="form-input-wrapper">
              <i className="fas fa-envelope form-input-icon" />
              <input
                id="login-email"
                type="email"
                className="form-input form-input--with-icon"
                value={form.email}
                onChange={e => setF(f => ({ ...f, email: e.target.value }))}
                required
                placeholder="you@evsu.edu.ph"
                autoFocus
                autoComplete="email"
              />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label" htmlFor="login-password">
              Password <span className="required">*</span>
            </label>
            <div className="form-input-wrapper">
              <i className="fas fa-lock form-input-icon" />
              <input
                id="login-password"
                type={showPw ? 'text' : 'password'}
                className="form-input form-input--with-icon"
                value={form.password}
                onChange={e => setF(f => ({ ...f, password: e.target.value }))}
                required
                placeholder="Enter your password"
                autoComplete="current-password"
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
          </div>
          {/* 
          <div style={{ textAlign: 'right', marginBottom: 'var(--space-1)' }}>
            <Link to="/forgot-password" style={{ fontSize: 'var(--text-sm)', color: 'var(--color-primary)' }}>
              Forgot password?
            </Link>
          </div> */}

          {captcha.enabled && (
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: 'var(--space-4)' }}>
              <TurnstileWidget
                siteKey={captcha.siteKey}
                onVerify={setCaptchaToken}
                onError={setError}
              />
            </div>
          )}

          <button
            type="submit"
            id="login-submit"
            className="btn btn--primary btn--full btn--lg"
            disabled={loading || (captcha.enabled && !captchaToken)}
            style={{ marginTop: 'var(--space-2)' }}
          >
            {loading
              ? <><div className="spinner" style={{ width: 18, height: 18, borderWidth: 2, marginRight: 'var(--space-2)' }} /> Logging in…</>
              : <><i className="fas fa-right-to-bracket" /> Login</>
            }
          </button>
        </form>

        <p style={{ textAlign: 'center', marginTop: 'var(--space-6)', fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
          Don't have an account? <Link to="/register" style={{ color: 'var(--color-primary)', fontWeight: 600 }}>Register here</Link>
        </p>
        <p style={{ textAlign: 'center', marginTop: 'var(--space-2)', fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
          <Link to="/forgot-password" style={{ color: 'var(--text-muted)' }}>Forgot your password?</Link>
        </p>
      </div>
    </div>
  );
}
