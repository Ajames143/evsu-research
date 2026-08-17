import { useState } from 'react';
import { useFetch }   from '../hooks/useFetch.js';
import api            from '../api/axios.js';
import StatusBadge    from '../components/ui/StatusBadge.jsx';
import Modal          from '../components/ui/Modal.jsx';
import FlashMessage   from '../components/ui/FlashMessage.jsx';
import { ReviewsSkeleton } from '../components/ui/Skeleton.jsx';

const FILTERS = [
  { key: 'all',          label: 'All Pending' },
  { key: 'submitted',    label: 'Submitted' },
  { key: 'under_review', label: 'Under Review' },
];

export default function Reviews() {
  const [filter,   setFilter]   = useState('all');
  const [modal,    setModal]    = useState(false);
  const [selected, setSelected] = useState(null);
  const [decision, setDecision] = useState('approve');
  const [comments, setComments] = useState('');
  const [flash,    setFlash]    = useState(null);
  const [saving,   setSaving]   = useState(false);

  const { data, loading, error, refetch } = useFetch('/reviews', { filter });

  const proposals = data?.proposals || [];
  const counts    = data?.counts    || {};

  const openReview = (proposal) => {
    setSelected(proposal);
    setDecision('approve');
    setComments('');
    setModal(true);
  };

  const handleMarkReviewing = async (id) => {
    try {
      await api.patch(`/reviews/${id}/mark`);
      refetch();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to mark as under review.' });
    }
  };

  const handleSubmitReview = async () => {
    if (!comments.trim()) return;
    setSaving(true);
    try {
      await api.post('/reviews', { proposal_id: selected.id, decision, comments });
      setFlash({ type: 'success', msg: 'Review submitted successfully.' });
      setModal(false);
      refetch();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to submit review.' });
    } finally { setSaving(false); }
  };

  const DECISION_COLORS = { approve: 'btn--success', revise: 'btn--warning', reject: 'btn--danger' };

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Review Panel</h1>
          <p className="content__subtitle">Review and act on submitted research proposals.</p>
        </div>
      </div>

      {flash && <FlashMessage type={flash.type} message={flash.msg} onClose={() => setFlash(null)} />}

      {/* Filter chips with counts */}
      <div className="filter-chips">
        {FILTERS.map(f => {
          const count = f.key === 'all' ? counts.all_count : f.key === 'submitted' ? counts.submitted_count : counts.under_review_count;
          const active = filter === f.key;
          return (
            <button
              key={f.key}
              className={`filter-chip${active ? ' filter-chip--active' : ''}`}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
              {count > 0 && <span className="filter-chip__count">{count}</span>}
            </button>
          );
        })}
      </div>

      {loading && <ReviewsSkeleton />}
      {error   && <div className="alert alert--danger">{error}</div>}

      {!loading && !error && (
        proposals.length === 0
          ? (
            <div className="card">
              <div className="empty-state">
                <i className="fas fa-clipboard-check empty-state__icon empty-state__icon--success" />
                <h3 className="empty-state__title">All caught up!</h3>
                <p className="empty-state__body">No proposals are pending review at this time.</p>
              </div>
            </div>
          )
          : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
              {proposals.map(p => (
                <div key={p.id} className="card" style={{ padding: 'var(--space-5)', display: 'flex', alignItems: 'center', gap: 'var(--space-4)', flexWrap: 'wrap' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', marginBottom: 'var(--space-2)' }}>
                      <h4 style={{ margin: 0, fontSize: 'var(--text-base)', fontWeight: 600 }}>{p.title}</h4>
                      <StatusBadge status={p.status} />
                    </div>
                    <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)', margin: 0 }}>
                      {p.first_name} {p.last_name} · {p.department} ·
                      Submitted: {p.submitted_at ? new Date(p.submitted_at).toLocaleDateString() : '—'}
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: 'var(--space-2)', flexShrink: 0 }}>
                    {p.status === 'submitted' && (
                      <button className="btn btn--ghost btn--sm" onClick={() => handleMarkReviewing(p.id)}>
                        <i className="fas fa-eye" /> Start Review
                      </button>
                    )}
                    <button className="btn btn--primary btn--sm" onClick={() => openReview(p)}>
                      <i className="fas fa-clipboard-check" /> Review
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
      )}

      {/* Review Modal */}
      <Modal open={modal} onClose={() => setModal(false)} title="Submit Review Decision"
        footer={<>
          <button className="btn btn--ghost" onClick={() => setModal(false)}>Cancel</button>
          <button className={`btn ${DECISION_COLORS[decision]}`} onClick={handleSubmitReview} disabled={saving || !comments.trim()}>
            {saving ? <><i className="fas fa-spinner fa-spin" /> Submitting…</> : 'Submit Review'}
          </button>
        </>}>
        {selected && (
          <>
            <p style={{ marginBottom: 'var(--space-4)', padding: 'var(--space-3)', background: 'var(--bg-card-hover)', borderRadius: 'var(--radius-md)', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
              <strong>{selected.title}</strong><br />
              {selected.first_name} {selected.last_name} · {selected.department}
            </p>

            <div className="form-group">
              <label className="form-label">Decision <span style={{ color: 'var(--color-danger)' }}>*</span></label>
              <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                {[{ key: 'approve', label: 'Approve', icon: 'fa-check' }, { key: 'revise', label: 'Request Revision', icon: 'fa-rotate-left' }, { key: 'reject', label: 'Reject', icon: 'fa-times' }].map(opt => (
                  <button key={opt.key} type="button"
                    className={`btn btn--sm ${decision === opt.key ? DECISION_COLORS[opt.key] : 'btn--ghost'}`}
                    onClick={() => setDecision(opt.key)}>
                    <i className={`fas ${opt.icon}`} /> {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Comments <span style={{ color: 'var(--color-danger)' }}>*</span></label>
              <textarea className="form-input form-textarea" rows={5} value={comments} onChange={e => setComments(e.target.value)}
                        placeholder="Provide detailed feedback for the instructor…" style={{ width: '100%', resize: 'vertical' }} />
              <span className="form-hint">Required — the instructor will be notified with these comments.</span>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
