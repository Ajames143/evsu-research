import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useFetch } from '../../hooks/useFetch.js';
import api from '../../api/axios.js';
import FlashMessage from '../../components/ui/FlashMessage.jsx';
import { useToast } from '../../components/ui/Toast.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import CoInvestigatorPanel from '../../components/ui/CoInvestigatorPanel.jsx';
import { ProposalDetailSkeleton } from '../../components/ui/Skeleton.jsx';

export default function ProposalEdit() {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const { data, loading, error: fetchError } = useFetch(`/proposals/${id}`);

  const [form, setF] = useState({
    title: '', abstract: '', objectives: '', methodology: '',
    expected_output: '', budget: '', funding_source: '',
    start_date: '', end_date: '',
  });
  const [files,   setFiles]   = useState([]);
  const [error,   setError]   = useState('');
  const [saving,  setSaving]  = useState(false);
  const [loaded,  setLoaded]  = useState(false);

  // Pre-populate form from fetched proposal
  useEffect(() => {
    if (data?.proposal && !loaded) {
      const p = data.proposal;
      setF({
        title:           p.title || '',
        abstract:        p.abstract || '',
        objectives:      p.objectives || '',
        methodology:     p.methodology || '',
        expected_output: p.expected_output || '',
        budget:          p.budget || '',
        funding_source:  p.funding_source || '',
        start_date:      p.start_date ? p.start_date.substring(0, 10) : '',
        end_date:        p.end_date   ? p.end_date.substring(0, 10) : '',
      });
      setLoaded(true);
    }
  }, [data, loaded]);

  const upd = (k) => (e) => setF(f => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e, thenSubmitForReview = false) => {
    e.preventDefault();
    setError(''); setSaving(true);
    try {
      await api.put(`/proposals/${id}`, form);
      if (thenSubmitForReview) {
        await api.patch(`/proposals/${id}/submit`);
        toast.success('Proposal saved and submitted for review.');
      } else {
        toast.success('Proposal updated successfully.');
      }
      navigate(`/proposals/${id}`);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to update proposal.');
    } finally { setSaving(false); }
  };

  if (loading) return <ProposalDetailSkeleton />;
  if (fetchError) return <div className="alert alert--danger">{fetchError}</div>;

  const proposal = data?.proposal;
  if (!proposal) return null;

  const existingDocs = data?.documents || [];
  const canEdit = ['draft', 'revision'].includes(proposal.status);

  const inputStyle = { width: '100%' };

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Edit Proposal</h1>
          <p className="content__subtitle">
            Update your research proposal details.
            <span style={{ marginLeft: 'var(--space-3)' }}>
              <StatusBadge status={proposal.status} />
            </span>
          </p>
        </div>
        <button className="btn btn--ghost" onClick={() => navigate(`/proposals/${id}`)}>
          <i className="fas fa-arrow-left" /> Back to Proposal
        </button>
      </div>

      {!canEdit && (
        <div className="alert alert--warning" style={{ marginBottom: 'var(--space-5)' }}>
          <i className="fas fa-lock" /> This proposal is currently <strong>{proposal.status}</strong> and some fields may not be editable.
        </div>
      )}

      <FlashMessage type="danger" message={error} onClose={() => setError('')} />

      <form onSubmit={handleSubmit}>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 'var(--space-5)', alignItems: 'start' }}>

          {/* Left column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <h3 className="card__title" style={{ marginBottom: 'var(--space-5)' }}>Basic Information</h3>

              <div className="form-group">
                <label className="form-label">Research Title <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                <input className="form-input" style={inputStyle} value={form.title} onChange={upd('title')} required placeholder="Enter the full title of your research" />
              </div>

              <div className="form-group">
                <label className="form-label">Abstract <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                <textarea className="form-input form-textarea" rows={5} style={inputStyle} value={form.abstract} onChange={upd('abstract')} required placeholder="A brief summary of your research (150–300 words)" />
                <span className="form-hint">{form.abstract.split(/\s+/).filter(Boolean).length} words</span>
              </div>

              <div className="form-group">
                <label className="form-label">Objectives <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                <textarea className="form-input form-textarea" rows={5} style={inputStyle} value={form.objectives} onChange={upd('objectives')} required placeholder="List your research objectives (one per line)" />
              </div>

              <div className="form-group">
                <label className="form-label">Methodology <span style={{ color: 'var(--color-danger)' }}>*</span></label>
                <textarea className="form-input form-textarea" rows={5} style={inputStyle} value={form.methodology} onChange={upd('methodology')} required placeholder="Describe your research methodology" />
              </div>

              <div className="form-group">
                <label className="form-label">Expected Output</label>
                <textarea className="form-input form-textarea" rows={3} style={inputStyle} value={form.expected_output} onChange={upd('expected_output')} placeholder="What are the expected deliverables?" />
              </div>
            </div>

            {/* Existing Documents */}
            {existingDocs.length > 0 && (
              <div className="card" style={{ padding: 'var(--space-6)' }}>
                <h3 className="card__title" style={{ marginBottom: 'var(--space-5)' }}>Existing Documents</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                  {existingDocs.map(doc => (
                    <div key={doc.id} style={{
                      display: 'flex', alignItems: 'center', gap: 'var(--space-3)',
                      padding: 'var(--space-3)', background: 'var(--bg-card-hover)', borderRadius: 'var(--radius-md)',
                    }}>
                      <i className="fas fa-file-pdf" style={{ color: 'var(--color-danger)' }} />
                      <span style={{ flex: 1, fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>{doc.file_name}</span>
                      <a href={`/${doc.file_path}`} target="_blank" rel="noreferrer" className="btn btn--ghost btn--sm">
                        <i className="fas fa-download" /> Download
                      </a>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right column */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <h3 className="card__title" style={{ marginBottom: 'var(--space-5)' }}>Research Details</h3>

              <div className="form-group">
                <label className="form-label">Budget (₱)</label>
                <input type="number" className="form-input" style={inputStyle} value={form.budget} onChange={upd('budget')} min={0} placeholder="0.00" />
              </div>

              <div className="form-group">
                <label className="form-label">Funding Source</label>
                <input className="form-input" style={inputStyle} value={form.funding_source} onChange={upd('funding_source')} placeholder="e.g. CHED, Institutional, etc." />
              </div>

              <div className="form-group">
                <label className="form-label">Start Date</label>
                <input type="date" className="form-input" style={inputStyle} value={form.start_date} onChange={upd('start_date')} />
              </div>

              <div className="form-group">
                <label className="form-label">End Date</label>
                <input type="date" className="form-input" style={inputStyle} value={form.end_date} onChange={upd('end_date')} />
              </div>
            </div>

            {/* Co-Investigators */}
            <div className="card" style={{ padding: 'var(--space-5)' }}>
              <h3 className="card__title" style={{ marginBottom: 'var(--space-4)' }}>
                <i className="fas fa-user-friends" style={{ marginRight: 6, color: 'var(--color-primary)' }} />
                Co-Investigators
              </h3>
              <CoInvestigatorPanel proposalId={proposal.id} />
            </div>

            {/* Reviewer Comments (if revision status) */}
            {proposal.status === 'revision' && data?.reviews?.length > 0 && (
              <div className="card" style={{ padding: 'var(--space-6)', borderLeft: '3px solid var(--color-warning)' }}>
                <h3 className="card__title" style={{ marginBottom: 'var(--space-4)', color: 'var(--color-warning)' }}>
                  <i className="fas fa-comment-dots" /> Reviewer Comments
                </h3>
                {data.reviews.slice(-3).map((r, i) => (
                  <div key={i} style={{
                    padding: 'var(--space-3)', background: 'var(--bg-card-hover)',
                    borderRadius: 'var(--radius-md)', marginBottom: 'var(--space-3)',
                    fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 1.6,
                  }}>
                    <p style={{ margin: 0 }}>{r.comments}</p>
                    <small style={{ color: 'var(--text-muted)' }}>
                      — {r.reviewer_first_name || 'Reviewer'} · {new Date(r.created_at).toLocaleDateString()}
                    </small>
                  </div>
                ))}
              </div>
            )}

            {/* Action buttons */}
            <div className="card" style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              {canEdit && (
                <button type="button" className="btn btn--primary" disabled={saving} style={{ justifyContent: 'center' }}
                        onClick={e => handleSubmit(e, true)}>
                  {saving ? <><i className="fas fa-spinner fa-spin" /> Submitting…</> : <><i className="fas fa-paper-plane" /> Save &amp; Submit for Review</>}
                </button>
              )}
              <button type="submit" className={`btn ${canEdit ? 'btn--ghost' : 'btn--primary'}`} disabled={saving} style={{ justifyContent: 'center' }}>
                {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : <><i className="fas fa-save" /> Save Changes</>}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => navigate(`/proposals/${id}`)} style={{ justifyContent: 'center' }}>
                <i className="fas fa-times" /> Cancel
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
