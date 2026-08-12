import { useState, useCallback } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useFetch }   from '../../hooks/useFetch.js';
import { useAuth }    from '../../contexts/AuthContext.jsx';
import api            from '../../api/axios.js';
import StatusBadge    from '../../components/ui/StatusBadge.jsx';
import Modal          from '../../components/ui/Modal.jsx';
import FlashMessage   from '../../components/ui/FlashMessage.jsx';
import LoadingSpinner from '../../components/ui/LoadingSpinner.jsx'; // kept for other uses
import { ProposalDetailSkeleton } from '../../components/ui/Skeleton.jsx';

const ACTIONS = [
  { key: 'approve',   label: 'Approve',     icon: 'fa-check',          className: 'btn--success' },
  { key: 'revise',    label: 'Request Revision', icon: 'fa-rotate-left', className: 'btn--warning' },
  { key: 'reject',    label: 'Reject',      icon: 'fa-times',          className: 'btn--danger' },
  { key: 'ongoing',   label: 'Mark Ongoing', icon: 'fa-spinner',       className: 'btn--primary' },
  { key: 'completed', label: 'Mark Completed', icon: 'fa-flag-checkered', className: 'btn--success' },
];

export default function ProposalDetail() {
  const { id }     = useParams();
  const { user }   = useAuth();
  const navigate    = useNavigate();
  const { data, loading, error, refetch } = useFetch(`/proposals/${id}`);

  const [modal,    setModal]   = useState(false);
  const [action,   setAction]  = useState('');
  const [comments, setComments] = useState('');
  const [flash,    setFlash]   = useState(null);
  const [saving,   setSaving]  = useState(false);
  const [chatLoading, setChatLoading] = useState(false);

  const openTeamChat = useCallback(async () => {
    setChatLoading(true);
    try {
      await api.post('/chat/conversations', { type: 'proposal_group', proposalId: id });
      navigate('/chat');
    } catch {
      setFlash({ type: 'danger', msg: 'Could not open team chat.' });
    } finally {
      setChatLoading(false);
    }
  }, [id, navigate]);

  if (loading) return <ProposalDetailSkeleton />;
  if (error)   return <div className="alert alert--danger">{error}</div>;

  const { proposal, documents = [], progress_updates = [], reviews = [] } = data || {};
  if (!proposal) return null;

  const canReview = (user?.role === 'admin' || user?.role === 'coordinator') &&
                    ['submitted','under_review','approved','ongoing'].includes(proposal.status);

  const openAction = (key) => { setAction(key); setComments(''); setModal(true); };

  const submitAction = async () => {
    if (!comments.trim()) return;
    setSaving(true);
    try {
      await api.patch(`/proposals/${id}/status`, { action, comments });
      setFlash({ type: 'success', msg: 'Status updated successfully.' });
      setModal(false);
      refetch();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to update status.' });
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    if (!window.confirm('Delete this proposal? This cannot be undone.')) return;
    try {
      await api.delete(`/proposals/${id}`);
      navigate('/proposals');
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to delete proposal.' });
    }
  };

  return (
    <div className="content animate-in">
      {flash && <FlashMessage type={flash.type} message={flash.msg} onClose={() => setFlash(null)} />}

      {/* Header */}
      <div className="content__header" style={{ flexWrap: 'wrap', gap: 'var(--space-3)' }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', marginBottom: 'var(--space-2)' }}>
            <Link to="/proposals" className="btn btn--ghost btn--sm"><i className="fas fa-arrow-left" /> Back</Link>
            <StatusBadge status={proposal.status} />
          </div>
          <h1 className="content__title" style={{ fontSize: 'var(--text-xl)' }}>{proposal.title}</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
            By <strong>{proposal.first_name} {proposal.last_name}</strong> · {proposal.department} · Submitted {proposal.submitted_at ? new Date(proposal.submitted_at).toLocaleDateString() : 'N/A'}
          </p>
        </div>

        <div className="content__actions" style={{ flexWrap: 'wrap' }}>
          {/* Team Chat button */}
          <button
            className="btn btn--ghost"
            onClick={openTeamChat}
            disabled={chatLoading}
            title="Open team chat for this proposal"
          >
            {chatLoading
              ? <i className="fas fa-circle-notch fa-spin" />
              : <i className="fas fa-comments" />}
            {' '}Team Chat
          </button>
          {/* Edit button — visible to owner for editable statuses */}
          {user?.instructor_id === proposal.instructor_id && ['draft','revision'].includes(proposal.status) && (
            <Link to={`/proposals/${id}/edit`} className="btn btn--ghost">
              <i className="fas fa-pen" /> Edit
            </Link>
          )}
          {canReview && ACTIONS.filter(a => {
            if (a.key === 'ongoing')   return proposal.status === 'approved';
            if (a.key === 'completed') return proposal.status === 'ongoing';
            return ['approve','revise','reject'].includes(a.key) && ['submitted','under_review'].includes(proposal.status);
          }).map(a => (
            <button key={a.key} className={`btn ${a.className}`} onClick={() => openAction(a.key)}>
              <i className={`fas ${a.icon}`} /> {a.label}
            </button>
          ))}
          {user?.role === 'admin' && (
            <button className="btn btn--danger" onClick={handleDelete}><i className="fas fa-trash" /></button>
          )}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 'var(--space-5)', alignItems: 'start' }}>
        {/* Main details */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          <div className="card" style={{ padding: 'var(--space-6)' }}>
            <h3 className="card__title">Abstract</h3>
            <p style={{ marginTop: 'var(--space-3)', lineHeight: 1.8 }}>{proposal.abstract}</p>
          </div>
          <div className="card" style={{ padding: 'var(--space-6)' }}>
            <h3 className="card__title">Objectives</h3>
            <p style={{ marginTop: 'var(--space-3)', lineHeight: 1.8, whiteSpace: 'pre-line' }}>{proposal.objectives}</p>
          </div>
          <div className="card" style={{ padding: 'var(--space-6)' }}>
            <h3 className="card__title">Methodology</h3>
            <p style={{ marginTop: 'var(--space-3)', lineHeight: 1.8, whiteSpace: 'pre-line' }}>{proposal.methodology}</p>
          </div>

          {/* Documents */}
          {documents.length > 0 && (
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <h3 className="card__title">Attached Documents</h3>
              <div style={{ marginTop: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                {documents.map(d => (
                  <a key={d.id} href={`/${d.file_path}`} target="_blank" rel="noreferrer"
                     style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', padding: 'var(--space-3)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', textDecoration: 'none', color: 'var(--text-primary)' }}>
                    <i className="fas fa-file-pdf" style={{ color: 'var(--color-danger)' }} />
                    <span style={{ flex: 1, fontSize: 'var(--text-sm)' }}>{d.file_name}</span>
                    <i className="fas fa-download" style={{ color: 'var(--text-muted)' }} />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Review History */}
          {reviews.length > 0 && (
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <h3 className="card__title">Review History</h3>
              <div style={{ marginTop: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
                {reviews.map(r => (
                  <div key={r.id} style={{ padding: 'var(--space-4)', borderRadius: 'var(--radius-md)', background: 'var(--bg-card-hover)', borderLeft: `3px solid ${r.decision === 'approve' ? 'var(--color-success)' : r.decision === 'reject' ? 'var(--color-danger)' : 'var(--color-warning)'}` }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 'var(--space-2)' }}>
                      <span style={{ fontWeight: 600, fontSize: 'var(--text-sm)' }}>{r.reviewer_name}</span>
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{new Date(r.created_at).toLocaleDateString()}</span>
                    </div>
                    <p style={{ fontSize: 'var(--text-sm)', margin: 0 }}>{r.comments}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sidebar info */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          <div className="card" style={{ padding: 'var(--space-5)' }}>
            <h4 style={{ marginBottom: 'var(--space-4)', fontSize: 'var(--text-sm)', fontWeight: 700, color: 'var(--text-muted)' }}>DETAILS</h4>
            {[
              { label: 'Budget', value: proposal.budget ? `₱${Number(proposal.budget).toLocaleString()}` : '—' },
              { label: 'Funding Source', value: proposal.funding_source || '—' },
              { label: 'Start Date', value: proposal.start_date ? new Date(proposal.start_date).toLocaleDateString() : '—' },
              { label: 'End Date',   value: proposal.end_date   ? new Date(proposal.end_date).toLocaleDateString()   : '—' },
              { label: 'Progress',   value: `${proposal.progress_percent || 0}%` },
            ].map(item => (
              <div key={item.label} style={{ display: 'flex', justifyContent: 'space-between', padding: 'var(--space-2) 0', borderBottom: '1px solid var(--border-color-subtle)', fontSize: 'var(--text-sm)' }}>
                <span style={{ color: 'var(--text-muted)' }}>{item.label}</span>
                <span style={{ fontWeight: 500 }}>{item.value}</span>
              </div>
            ))}
          </div>

          {/* Progress updates */}
          {progress_updates.length > 0 && (
            <div className="card" style={{ padding: 'var(--space-5)' }}>
              <h4 style={{ marginBottom: 'var(--space-4)', fontSize: 'var(--text-sm)', fontWeight: 700, color: 'var(--text-muted)' }}>PROGRESS UPDATES</h4>
              {progress_updates.slice(0, 5).map(p => (
                <div key={p.id} style={{ marginBottom: 'var(--space-3)', paddingBottom: 'var(--space-3)', borderBottom: '1px solid var(--border-color-subtle)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 'var(--text-xs)', marginBottom: 4 }}>
                    <span style={{ fontWeight: 600 }}>{p.milestone}</span>
                    <span style={{ color: 'var(--color-primary)', fontWeight: 700 }}>{p.percentage}%</span>
                  </div>
                  <div style={{ height: 4, background: 'var(--border-color)', borderRadius: 'var(--radius-full)' }}>
                    <div style={{ height: '100%', width: `${p.percentage}%`, background: 'var(--color-primary)', borderRadius: 'var(--radius-full)' }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Review Action Modal */}
      <Modal open={modal} onClose={() => setModal(false)} title={ACTIONS.find(a => a.key === action)?.label || 'Review'}
        footer={<>
          <button className="btn btn--ghost" onClick={() => setModal(false)}>Cancel</button>
          <button className={`btn ${ACTIONS.find(a => a.key === action)?.className}`} onClick={submitAction} disabled={saving || !comments.trim()}>
            {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : 'Confirm'}
          </button>
        </>}>
        <p style={{ marginBottom: 'var(--space-4)', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
          Proposal: <strong>{proposal.title}</strong>
        </p>
        <div className="form-group">
          <label className="form-label">Comments / Remarks <span style={{ color: 'var(--color-danger)' }}>*</span></label>
          <textarea className="form-input form-textarea" rows={4} value={comments} onChange={e => setComments(e.target.value)}
                    placeholder="Enter your review comments..." style={{ resize: 'vertical' }} />
        </div>
      </Modal>
    </div>
  );
}
