import { useState } from 'react';
import { useFetch } from '../hooks/useFetch.js';
import api          from '../api/axios.js';
import FlashMessage from '../components/ui/FlashMessage.jsx';
import LoadingSpinner from '../components/ui/LoadingSpinner.jsx';

export default function Progress() {
  const [flash,   setFlash]   = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setF]  = useState({ proposal_id: '', milestone: '', percentage: '', remarks: '' });
  const [saving, setSaving]   = useState(false);

  const { data: progressData, loading, error, refetch } = useFetch('/progress');

  const upd = (k) => (e) => setF(f => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.post('/progress', form);
      setFlash({ type: 'success', msg: 'Progress update saved.' });
      setShowForm(false);
      setF({ proposal_id: '', milestone: '', percentage: '', remarks: '' });
      refetch();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to save.' });
    } finally { setSaving(false); }
  };

  const updates = Array.isArray(progressData) ? progressData : [];

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Progress Updates</h1>
          <p className="content__subtitle">Track milestone progress for research proposals.</p>
        </div>
        <div className="content__actions">
          <button className="btn btn--primary" onClick={() => setShowForm(s => !s)}>
            <i className={`fas ${showForm ? 'fa-times' : 'fa-plus'}`} /> {showForm ? 'Cancel' : 'Add Update'}
          </button>
        </div>
      </div>

      {flash && <FlashMessage type={flash.type} message={flash.msg} onClose={() => setFlash(null)} />}

      {/* Add form */}
      {showForm && (
        <div className="card" style={{ padding: 'var(--space-6)', marginBottom: 'var(--space-5)' }}>
          <h3 className="card__title" style={{ marginBottom: 'var(--space-4)' }}>New Progress Update</h3>
          <form onSubmit={handleSubmit}>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Proposal ID *</label>
                <input type="number" className="form-input" value={form.proposal_id} onChange={upd('proposal_id')} required placeholder="Enter proposal ID" />
              </div>
              <div className="form-group">
                <label className="form-label">Percentage (%) *</label>
                <input type="number" className="form-input" value={form.percentage} onChange={upd('percentage')} min={0} max={100} required />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Milestone *</label>
              <input className="form-input" value={form.milestone} onChange={upd('milestone')} required placeholder="e.g. Data collection completed" style={{ width: '100%' }} />
            </div>
            <div className="form-group">
              <label className="form-label">Remarks</label>
              <textarea className="form-input form-textarea" rows={3} value={form.remarks} onChange={upd('remarks')} style={{ width: '100%' }} />
            </div>
            <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
              <button type="submit" className="btn btn--primary" disabled={saving}>
                {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : <><i className="fas fa-save" /> Save Update</>}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setShowForm(false)}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {loading && <LoadingSpinner fullPage />}
      {error   && <div className="alert alert--danger">{error}</div>}

      {!loading && !error && (
        updates.length === 0
          ? (
            <div className="card" style={{ padding: 'var(--space-12)', textAlign: 'center' }}>
              <i className="fas fa-chart-line" style={{ fontSize: '3rem', color: 'var(--text-disabled)', display: 'block', marginBottom: 'var(--space-4)' }} />
              <h3>No progress updates yet</h3>
              <p style={{ color: 'var(--text-muted)' }}>Click "Add Update" to log your first milestone.</p>
            </div>
          )
          : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              {updates.map(u => (
                <div key={u.id} className="card" style={{ padding: 'var(--space-5)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 'var(--space-3)' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 'var(--text-base)' }}>{u.milestone}</div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
                        {u.proposal_title} · {new Date(u.created_at).toLocaleDateString()}
                      </div>
                    </div>
                    <span style={{ fontSize: 'var(--text-xl)', fontWeight: 800, color: 'var(--color-primary)', fontFamily: 'var(--font-heading)' }}>{u.percentage}%</span>
                  </div>
                  <div style={{ height: 8, background: 'var(--border-color)', borderRadius: 'var(--radius-full)', overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${u.percentage}%`, background: u.percentage === 100 ? 'var(--color-success)' : 'var(--color-primary)', borderRadius: 'var(--radius-full)', transition: 'width 0.5s ease' }} />
                  </div>
                  {u.remarks && <p style={{ marginTop: 'var(--space-3)', fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>{u.remarks}</p>}
                </div>
              ))}
            </div>
          )
      )}
    </div>
  );
}
