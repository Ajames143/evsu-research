import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/axios.js';
import FlashMessage from '../../components/ui/FlashMessage.jsx';

export default function InstructorCreate() {
  const navigate = useNavigate();
  const [departments, setDepts] = useState([]);
  const [form, setF] = useState({
    first_name:'', middle_name:'', last_name:'', email:'', password:'',
    department_id:'', employee_id:'', academic_rank:'', specialization:'',
    highest_degree:'', phone:'', bio:'',
  });
  const [error,  setError]  = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get('/instructors/meta/departments').then(r => setDepts(r.data)).catch(() => {});
  }, []);

  const upd = (k) => (e) => setF(f => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(''); setSaving(true);
    try {
      await api.post('/instructors', form);
      navigate('/instructors');
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to create instructor.');
    } finally { setSaving(false); }
  };

  const RANKS = ['Instructor I','Instructor II','Instructor III','Assistant Professor I','Assistant Professor II','Assistant Professor III','Associate Professor I','Associate Professor II','Professor I','Professor II'];
  const DEGREES = ['Bachelor\'s Degree','Master\'s Degree','Doctor of Philosophy (PhD)','Doctor of Education (EdD)'];

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Add New Instructor</h1>
          <p className="content__subtitle">Create an instructor account and profile.</p>
        </div>
      </div>

      <FlashMessage type="danger" message={error} onClose={() => setError('')} />

      <form onSubmit={handleSubmit}>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 'var(--space-5)' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <h3 className="card__title" style={{ marginBottom: 'var(--space-5)' }}>Personal Information</h3>
              <div className="form-row">
                <div className="form-group"><label className="form-label">First Name *</label><input className="form-input" value={form.first_name} onChange={upd('first_name')} required /></div>
                <div className="form-group"><label className="form-label">Middle Name</label><input className="form-input" value={form.middle_name} onChange={upd('middle_name')} /></div>
                <div className="form-group"><label className="form-label">Last Name *</label><input className="form-input" value={form.last_name} onChange={upd('last_name')} required /></div>
              </div>
              <div className="form-row">
                <div className="form-group"><label className="form-label">Email *</label><input type="email" className="form-input" value={form.email} onChange={upd('email')} required /></div>
                <div className="form-group"><label className="form-label">Phone</label><input type="tel" className="form-input" value={form.phone} onChange={upd('phone')} /></div>
              </div>
              <div className="form-group"><label className="form-label">Bio</label><textarea className="form-input form-textarea" rows={3} value={form.bio} onChange={upd('bio')} style={{ width: '100%' }} /></div>
            </div>

            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <h3 className="card__title" style={{ marginBottom: 'var(--space-5)' }}>Account Credentials</h3>
              <div className="form-row">
                <div className="form-group"><label className="form-label">Password *</label><input type="password" className="form-input" value={form.password} onChange={upd('password')} required minLength={8} placeholder="Min. 8 characters" /></div>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <h3 className="card__title" style={{ marginBottom: 'var(--space-5)' }}>Academic Profile</h3>
              <div className="form-group"><label className="form-label">Department *</label>
                <select className="form-input" value={form.department_id} onChange={upd('department_id')} required>
                  <option value="">Select…</option>
                  {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div className="form-group"><label className="form-label">Employee ID</label><input className="form-input" value={form.employee_id} onChange={upd('employee_id')} /></div>
              <div className="form-group"><label className="form-label">Academic Rank</label>
                <select className="form-input" value={form.academic_rank} onChange={upd('academic_rank')}>
                  <option value="">Select…</option>
                  {RANKS.map(r => <option key={r} value={r}>{r}</option>)}
                </select>
              </div>
              <div className="form-group"><label className="form-label">Highest Degree</label>
                <select className="form-input" value={form.highest_degree} onChange={upd('highest_degree')}>
                  <option value="">Select…</option>
                  {DEGREES.map(d => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
              <div className="form-group"><label className="form-label">Specialization</label><input className="form-input" value={form.specialization} onChange={upd('specialization')} /></div>
            </div>

            <div className="card" style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              <button type="submit" className="btn btn--primary" disabled={saving} style={{ justifyContent: 'center' }}>
                {saving ? <><i className="fas fa-spinner fa-spin" /> Creating…</> : <><i className="fas fa-user-plus" /> Create Instructor</>}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => navigate('/instructors')} style={{ justifyContent: 'center' }}>
                <i className="fas fa-times" /> Cancel
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
