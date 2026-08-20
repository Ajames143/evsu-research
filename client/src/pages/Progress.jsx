import { useState } from 'react';
import { useFetch } from '../hooks/useFetch.js';
import api          from '../api/axios.js';
import { formatDate } from '../utils/helpers.js';
import FlashMessage   from '../components/ui/FlashMessage.jsx';
import { ProgressSkeleton } from '../components/ui/Skeleton.jsx';
import { useAuth } from '../contexts/AuthContext.jsx';

export default function Progress() {
  const { user } = useAuth();
  // Staff and Director read progress; they do not log it. The API enforces
  // this too — hiding the control keeps the UI honest about it.
  const canWrite = ['admin', 'coordinator', 'faculty'].includes(user?.role);

  const [flash,    setFlash]    = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setF]  = useState({ proposal_id: '', milestone: '', percentage: '', remarks: '' });
  const [saving, setSaving]     = useState(false);

  const { data: progressData, loading, error, refetch } = useFetch('/progress');
  // Fetch proposals for the dropdown so users don't have to type a raw ID
  const { data: proposalData } = useFetch('/proposals?per_page=200');
  const proposals = proposalData?.data || [];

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

  const updates = progressData?.data || [];

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Progress Updates</h1>
          <p className="content__subtitle">Track milestone progress for research proposals.</p>
        </div>
        <div className="content__actions">
          <button className="btn btn--primary" onClick={() => setShowForm(s => !s)} hidden={!canWrite}>
            <i className={`fas ${showForm ? 'fa-times' : 'fa-plus'}`} />
            {showForm ? 'Cancel' : 'Add Update'}
          </button>
        </div>
      </div>

      {flash && <FlashMessage type={flash.type} message={flash.msg} onClose={() => setFlash(null)} />}

      {/* Add form */}
      {showForm && canWrite && (
        <div className="card" style={{ marginBottom: 'var(--space-5)' }}>
          <h3 className="card__title" style={{ marginBottom: 'var(--space-5)' }}>
            <i className="fas fa-chart-line" style={{ color: 'var(--color-primary)', marginRight: 'var(--space-2)' }} />
            New Progress Update
          </h3>
          <form onSubmit={handleSubmit}>
            <div className="form-group">
              <label className="form-label" htmlFor="progress-proposal">
                Proposal <span className="required">*</span>
              </label>
              <select
                id="progress-proposal"
                className="form-select"
                value={form.proposal_id}
                onChange={upd('proposal_id')}
                required
              >
                <option value="">— Select a proposal —</option>
                {proposals.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.title} {p.status ? `(${p.status.replace('_', ' ')})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="progress-milestone">
                  Milestone <span className="required">*</span>
                </label>
                <input
                  id="progress-milestone"
                  className="form-input"
                  value={form.milestone}
                  onChange={upd('milestone')}
                  required
                  placeholder="e.g. Data collection completed"
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="progress-pct">
                  Completion (%) <span className="required">*</span>
                </label>
                <input
                  id="progress-pct"
                  type="number"
                  className="form-input"
                  value={form.percentage}
                  onChange={upd('percentage')}
                  min={0}
                  max={100}
                  required
                  placeholder="0 – 100"
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="progress-remarks">Remarks</label>
              <textarea
                id="progress-remarks"
                className="form-input form-textarea"
                rows={3}
                value={form.remarks}
                onChange={upd('remarks')}
                placeholder="Optional notes or observations…"
              />
            </div>

            <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
              <button type="submit" className="btn btn--primary" disabled={saving}>
                {saving
                  ? <><i className="fas fa-spinner fa-spin" /> Saving…</>
                  : <><i className="fas fa-save" /> Save Update</>
                }
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setShowForm(false)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {loading && <ProgressSkeleton />}
      {error   && <div className="alert alert--danger">{error}</div>}

      {!loading && !error && (
        updates.length === 0
          ? (
            <div className="card">
              <div className="empty-state">
                <i className="fas fa-chart-line empty-state__icon" />
                <h3 className="empty-state__title">No progress updates yet</h3>
                <p className="empty-state__body">
                  Click "Add Update" above to log your first milestone.
                </p>
              </div>
            </div>
          )
          : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              {updates.map(u => (
                <div key={u.id} className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 'var(--space-3)' }}>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 'var(--text-base)', color: 'var(--text-primary)' }}>
                        {u.milestone}
                      </div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
                        {u.proposal_title} · {formatDate(u.created_at)}
                      </div>
                    </div>
                    <span style={{
                      fontSize: 'var(--text-xl)', fontWeight: 800,
                      color: u.percentage === 100 ? 'var(--color-success)' : 'var(--color-primary)',
                      fontFamily: 'var(--font-heading)',
                    }}>
                      {u.percentage}%
                    </span>
                  </div>

                  <div className="progress-bar">
                    <div
                      className={`progress-bar__fill${u.percentage === 100 ? ' progress-bar__fill--complete' : ''}`}
                      style={{ width: `${u.percentage}%` }}
                    />
                  </div>

                  {u.remarks && (
                    <p style={{ marginTop: 'var(--space-3)', fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                      {u.remarks}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )
      )}
    </div>
  );
}
