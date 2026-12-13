import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { authApi } from '../api/authApi';
import PasswordRequirements, { passwordProblem, useCapsLock, CapsLockHint } from '../components/ui/PasswordRequirements.jsx';
import TurnstileWidget, { resetTurnstile } from '../components/ui/TurnstileWidget.jsx';

export default function Register() {
  const caps = useCapsLock();
  const [departments, setDepts] = useState([]);
  const [form, setF] = useState({
    first_name: '',
    last_name: '',
    email: '',
    department_id: '',
    password: '',
    password_confirm: '',
  });
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [captcha, setCaptcha] = useState({ enabled: false, siteKey: null });
  const [captchaToken, setCaptchaToken] = useState('');
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState('');

  useEffect(() => {
    authApi.departments().then(r => setDepts(r.data)).catch(() => { });
    authApi.captchaConfig()
      .then(r => setCaptcha(r.data))
      .catch(() => setCaptcha({ enabled: false, siteKey: null }));
  }, []);

  const upd = (k) => (e) => setF(f => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!agreed) { setError('You must agree to the Terms of Service and Privacy Policy.'); return; }
    if (captcha.enabled && !captchaToken) { setError('Please complete the human verification check.'); return; }
    const pwProblem = passwordProblem(form.password);
    if (pwProblem) { setError(pwProblem); return; }
    setError(''); setLoading(true);
    try {
      await authApi.register({ ...form, captchaToken });
      setSuccess('Account created! Please check your email inbox and click the verification link to activate your account.');
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed. Please try again.');
      if (captcha.enabled) { setCaptchaToken(''); resetTurnstile(); }
    } finally { setLoading(false); }
  };

  return (
    <div className="auth-layout">
      {/*<div style={{ position: 'absolute', top: '1.25rem', left: '1.5rem', zIndex: 10 }}>
        <Link to="/landing" className="auth-back-btn">
          <i className="fas fa-arrow-left" /> Return to Portal
        </Link>
      </div>*/}

      <div className="auth-card auth-card--register">

        {/* Header */}
        <div className="auth-card__header">
          <div className="auth-card__seals">
            <img src="/evsu-logo.png" alt="EVSU Crest" className="auth-card__seal" />
            <div className="auth-card__seal-divider" />
            <img src="/rmeims-logo3.png" alt="RMEIMS Emblem" className="auth-card__seal" />
          </div>
          <div className="auth-card__institution">EASTERN VISAYAS STATE UNIVERSITY</div>
          <h1 className="auth-card__title">Create Faculty Account</h1>
          <p className="auth-card__description">
            Register to submit research proposals and track institutional evaluations
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="alert alert--danger" style={{ marginBottom: 'var(--space-5)' }}>
            <span className="alert__icon"><i className="fas fa-exclamation-circle" /></span>
            <div className="alert__content">{error}</div>
            <button type="button" className="alert__close" aria-label="Dismiss message" onClick={() => setError('')}><i className="fas fa-times" /></button>
          </div>
        )}

        {/* Success Alert */}
        {success && (
          <div className="alert alert--success" style={{ marginBottom: 'var(--space-5)' }}>
            <span className="alert__icon"><i className="fas fa-check-circle" /></span>
            <div className="alert__content">{success}</div>
          </div>
        )}

        {success && (
          <div style={{ marginBottom: 'var(--space-5)', textAlign: 'center', fontSize: 'var(--text-sm)' }}>
            {resendMessage && <p style={{ color: 'var(--color-success)', marginBottom: 'var(--space-3)' }}>{resendMessage}</p>}
            <button
              type="button"
              className="btn btn--ghost"
              disabled={resending}
              onClick={async () => {
                setResending(true);
                setResendMessage('');
                try {
                  const response = await authApi.resendVerification(form.email, captchaToken);
                  setResendMessage(response.data?.message || 'If the account is pending, a new link has been sent.');
                } catch (err) {
                  setResendMessage(err.response?.data?.error || 'Unable to resend right now. Please try again later.');
                } finally { setResending(false); }
              }}
            >
              <i className="fas fa-paper-plane" /> {resending ? 'Sending…' : 'Resend verification email'}
            </button>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit}>

          {/* First Name / Last Name */}
          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="reg-first-name">
                First Name <span className="required">*</span>
              </label>
              <div className="form-input-wrapper">
                <i className="fas fa-user form-input-icon" />
                <input
                  id="reg-first-name"
                  type="text"
                  className="form-input form-input--with-icon"
                  value={form.first_name}
                  onChange={upd('first_name')}
                  required
                  placeholder="Juan"
                  autoFocus
                  autoComplete="given-name"
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label" htmlFor="reg-last-name">
                Last Name <span className="required">*</span>
              </label>
              <div className="form-input-wrapper">
                <i className="fas fa-user form-input-icon" />
                <input
                  id="reg-last-name"
                  type="text"
                  className="form-input form-input--with-icon"
                  value={form.last_name}
                  onChange={upd('last_name')}
                  required
                  placeholder="Dela Cruz"
                  autoComplete="family-name"
                />
              </div>
            </div>
          </div>

          {/* Email */}
          <div className="form-group">
            <label className="form-label" htmlFor="reg-email">
              Email Address <span className="required">*</span>
            </label>
            <div className="form-input-wrapper">
              <i className="fas fa-envelope form-input-icon" />
              <input
                id="reg-email"
                type="email"
                className="form-input form-input--with-icon"
                value={form.email}
                onChange={upd('email')}
                required
                placeholder="you@evsu.edu.ph"
                autoComplete="email"
              />
            </div>
          </div>

          {/* Department */}
          <div className="form-group">
            <label className="form-label" htmlFor="reg-department">
              Department / Academic Unit <span className="required">*</span>
            </label>
            <div className="form-input-wrapper">
              <i className="fas fa-building form-input-icon" />
              <select
                id="reg-department"
                className="form-input form-input--with-icon"
                value={form.department_id}
                onChange={upd('department_id')}
                required
              >
                <option value="">Select your department or unit</option>
                {departments.map(d => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Password & Confirm Password side-by-side */}
          <div className="form-row">
            <div className="form-group">
              <label className="form-label" htmlFor="reg-password">
                Password <span className="required">*</span>
              </label>
              <div className="form-input-wrapper">
                <i className="fas fa-lock form-input-icon" />
                <input
                  id="reg-password"
                  type={showPw ? 'text' : 'password'}
                  className="form-input form-input--with-icon"
                  value={form.password}
                  onChange={upd('password')}
                  required
                  minLength={8}
                  placeholder="Create a password"
                  autoComplete="new-password"
                  style={{ paddingRight: '2.5rem' }}
                  {...caps.handlers}
                />
                <button
                  type="button"
                  className="form-input-action"
                  onClick={() => setShowPw(s => !s)}
                  aria-label={showPw ? 'Hide password' : 'Show password'}
                >
                  <i className={`fas ${showPw ? 'fa-eye-slash' : 'fa-eye'}`} />
                </button>
              </div>
              {caps.on && <CapsLockHint />}
              <PasswordRequirements password={form.password} />
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="reg-confirm-password">
                Confirm Password <span className="required">*</span>
              </label>
              <div className="form-input-wrapper">
                <i className="fas fa-lock form-input-icon" />
                <input
                  id="reg-confirm-password"
                  type={showConfirmPw ? 'text' : 'password'}
                  className="form-input form-input--with-icon"
                  value={form.password_confirm}
                  onChange={upd('password_confirm')}
                  required
                  minLength={8}
                  placeholder="Confirm password"
                  autoComplete="new-password"
                  style={{ paddingRight: '2.5rem' }}
                />
                <button
                  type="button"
                  className="form-input-action"
                  onClick={() => setShowConfirmPw(s => !s)}
                  aria-label={showConfirmPw ? 'Hide confirm password' : 'Show confirm password'}
                >
                  <i className={`fas ${showConfirmPw ? 'fa-eye-slash' : 'fa-eye'}`} />
                </button>
              </div>
            </div>
          </div>

          {/* Terms checkbox */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-2)', marginBottom: 'var(--space-5)', marginTop: 'var(--space-1)' }}>
            <input
              id="reg-terms"
              type="checkbox"
              checked={agreed}
              onChange={e => setAgreed(e.target.checked)}
              style={{ marginTop: 3, accentColor: 'var(--color-primary)', width: 16, height: 16, flexShrink: 0, cursor: 'pointer' }}
            />
            <label htmlFor="reg-terms" style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', cursor: 'pointer', lineHeight: 1.5 }}>
              I agree to the{' '}
              <Link to="/terms" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-primary)', fontWeight: 600, textDecoration: 'none' }}>
                Terms of Service
              </Link>
              {' '}and{' '}
              <Link to="/privacy" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--color-primary)', fontWeight: 600, textDecoration: 'none' }}>
                Privacy Policy
              </Link>
            </label>
          </div>

          {captcha.enabled && (
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 'var(--space-5)' }}>
              <TurnstileWidget siteKey={captcha.siteKey} onVerify={setCaptchaToken} onError={setError} />
            </div>
          )}

          {/* Submit */}
          <button
            type="submit"
            id="reg-submit"
            className="btn btn--primary btn--full btn--lg"
            disabled={loading || (captcha.enabled && !captchaToken)}
          >
            {loading
              ? <><div className="spinner" style={{ width: 18, height: 18, borderWidth: 2, marginRight: 'var(--space-2)' }} /> Creating account…</>
              : <><i className="fas fa-user-plus" /> Register</>
            }
          </button>
        </form>

        <p style={{ textAlign: 'center', marginTop: 'var(--space-5)', fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
          Already have an account?{' '}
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
