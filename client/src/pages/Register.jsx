import { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import api from '../api/axios.js';
import FlashMessage from '../components/ui/FlashMessage.jsx';

export default function Register() {
  const navigate = useNavigate();
  const [departments, setDepts] = useState([]);
  const [form, setF] = useState({ first_name:'', last_name:'', email:'', password:'', password_confirm:'', department_id:'' });
  const [error,   setError]   = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get('/auth/departments').then(r => setDepts(r.data)).catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(''); setLoading(true);
    try {
      const res = await api.post('/auth/register', form);
      setSuccess(res.data.message);
      setTimeout(() => navigate('/login'), 2500);
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed.');
    } finally { setLoading(false); }
  };

  const upd = (k) => (e) => setF(f => ({ ...f, [k]: e.target.value }));

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-body)', padding: 'var(--space-4)' }}>
      <div style={{ width: '100%', maxWidth: 500 }}>
        <div style={{ textAlign: 'center', marginBottom: 'var(--space-8)' }}>
          <div style={{ width: 56, height: 56, borderRadius: 'var(--radius-lg)', background: 'var(--color-primary)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto var(--space-4)', boxShadow: 'var(--shadow-glow-primary)' }}>
            <span style={{ color: '#fff', fontFamily: 'var(--font-heading)', fontWeight: 800, fontSize: 'var(--text-2xl)' }}>E</span>
          </div>
          <h1 style={{ fontSize: 'var(--text-2xl)', marginBottom: 'var(--space-1)' }}>Create Account</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>Register as an instructor to submit proposals</p>
        </div>

        <div className="card" style={{ padding: 'var(--space-8)' }}>
          <FlashMessage type="danger"  message={error}   onClose={() => setError('')} />
          <FlashMessage type="success" message={success} onClose={() => setSuccess('')} />

          <form onSubmit={handleSubmit}>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">First Name *</label>
                <input className="form-input" value={form.first_name} onChange={upd('first_name')} required placeholder="Juan" />
              </div>
              <div className="form-group">
                <label className="form-label">Last Name *</label>
                <input className="form-input" value={form.last_name} onChange={upd('last_name')} required placeholder="Dela Cruz" />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Email Address *</label>
              <input type="email" className="form-input" value={form.email} onChange={upd('email')} required placeholder="you@evsu.edu.ph" />
            </div>

            <div className="form-group">
              <label className="form-label">Department *</label>
              <select className="form-input" value={form.department_id} onChange={upd('department_id')} required>
                <option value="">Select department…</option>
                {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Password *</label>
                <input type="password" className="form-input" value={form.password} onChange={upd('password')} required minLength={8} placeholder="Min. 8 characters" />
              </div>
              <div className="form-group">
                <label className="form-label">Confirm Password *</label>
                <input type="password" className="form-input" value={form.password_confirm} onChange={upd('password_confirm')} required minLength={8} placeholder="Repeat password" />
              </div>
            </div>

            <button type="submit" className="btn btn--primary" disabled={loading} style={{ width: '100%', marginTop: 'var(--space-4)', justifyContent: 'center' }}>
              {loading ? <><i className="fas fa-spinner fa-spin" /> Creating account…</> : <><i className="fas fa-user-plus" /> Create Account</>}
            </button>
          </form>

          <p style={{ textAlign: 'center', marginTop: 'var(--space-5)', fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
            Already have an account? <Link to="/login">Sign in</Link>
          </p>
        </div>
      </div>
    </div>
  );
}
