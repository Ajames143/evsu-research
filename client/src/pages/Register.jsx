import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/axios.js';

export default function Register() {
  const navigate = useNavigate();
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

  useEffect(() => {
    api.get('/auth/departments').then(r => setDepts(r.data)).catch(() => { });
  }, []);

  const upd = (k) => (e) => setF(f => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!agreed) { setError('You must agree to the Terms of Service and Privacy Policy.'); return; }
    setError(''); setLoading(true);
    try {
      const res = await api.post('/auth/register', form);
      setSuccess(res.data.message || 'Account created! Redirecting to login…');
      setTimeout(() => navigate('/login'), 2500);
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed. Please try again.');
    } finally { setLoading(false); }
  };

  return (
    <div className="auth-layout">
      <div className="auth-card auth-card--register">

        {/* Header */}
        <div className="auth-card__header">
          <img
            src="/evsu-logo.png"
            alt="EVSU Seal"
            className="auth-card__logo-img"
          />
          <h1 className="auth-card__title">Create Account</h1>
          <p className="auth-card__description">
            Join EVSU RMEIMS to manage your research projects
          </p>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="alert alert--danger" style={{ marginBottom: 'var(--space-5)' }}>
            <span className="alert__icon"><i className="fas fa-exclamation-circle" /></span>
            <div className="alert__content">{error}</div>
            <button className="alert__close" onClick={() => setError('')}><i className="fas fa-times" /></button>
          </div>
        )}

        {/* Success Alert */}
        {success && (
          <div className="alert alert--success" style={{ marginBottom: 'var(--space-5)' }}>
            <span className="alert__icon"><i className="fas fa-check-circle" /></span>
            <div className="alert__content">{success}</div>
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
              Department <span className="required">*</span>
            </label>
            <div className="form-input-wrapper">
              <select
                id="reg-department"
                className="form-input"
                value={form.department_id}
                onChange={upd('department_id')}
                required
                style={{ paddingLeft: 'var(--space-3)' }}
              >
                <option value="">Select your department</option>
                {departments.map(d => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
          </div>

          {/* Password */}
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
          </div>

          {/* Confirm Password */}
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
                style={{ paddingRight: '2.75rem' }}
              />
              <button
                type="button"
                className="form-input-action"
                onClick={() => setShowConfirmPw(s => !s)}
                tabIndex={-1}
                aria-label={showConfirmPw ? 'Hide confirm password' : 'Show confirm password'}
              >
                <i className={`fas ${showConfirmPw ? 'fa-eye-slash' : 'fa-eye'}`} />
              </button>
            </div>
          </div>

          {/* Terms checkbox */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-2)', marginBottom: 'var(--space-5)', marginTop: 'var(--space-1)' }}>
            <input
              id="reg-terms"
              type="checkbox"
              checked={agreed}
              onChange={e => setAgreed(e.target.checked)}
              style={{ marginTop: 2, accentColor: 'var(--color-primary)', width: 16, height: 16, flexShrink: 0, cursor: 'pointer' }}
            />
            <label htmlFor="reg-terms" style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', cursor: 'pointer', lineHeight: 1.5 }}>
              I agree to the{' '}
              <a href="#" style={{ color: 'var(--color-primary)', fontWeight: 600, textDecoration: 'none' }}>
                Terms of Service
              </a>
              {' '}and{' '}
              <a href="#" style={{ color: 'var(--color-primary)', fontWeight: 600, textDecoration: 'none' }}>
                Privacy Policy
              </a>
            </label>
          </div>

          {/* Submit */}
          <button
            type="submit"
            id="reg-submit"
            className="btn btn--primary btn--full btn--lg"
            disabled={loading}
          >
            {loading
              ? <><div className="spinner" style={{ width: 18, height: 18, borderWidth: 2, marginRight: 'var(--space-2)' }} /> Creating account…</>
              : <><i className="fas fa-user-plus" /> Register</>
            }
          </button>
        </form>

        <p style={{ textAlign: 'center', marginTop: 'var(--space-6)', fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
          Already have an account?{' '}
          <Link to="/login" style={{ color: 'var(--color-primary)', fontWeight: 600 }}>Login</Link>
        </p>

      </div>
    </div>
  );
}
