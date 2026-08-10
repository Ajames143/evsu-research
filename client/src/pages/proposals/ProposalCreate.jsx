import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../../api/axios.js';
import { useToast } from '../../components/ui/Toast.jsx';
import CategorySelector from '../../components/ui/CategorySelector.jsx';
import FlashMessage from '../../components/ui/FlashMessage.jsx';

export default function ProposalCreate() {
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setF] = useState({
    title: '', abstract: '', objectives: '', methodology: '',
    expected_output: '', budget: '', funding_source: '',
    start_date: '', end_date: '',
  });
  const [files,       setFiles]       = useState([]);
  const [categoryIds, setCategoryIds] = useState([]);
  const [error,       setError]       = useState('');
  const [saving,      setSaving]      = useState(false);

  const upd = (k) => (e) => setF(f => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e, action = 'draft') => {
    e.preventDefault();
    setError(''); setSaving(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => fd.append(k, v));
      fd.append('action', action);
      files.forEach(f => fd.append('documents', f));

      const res = await api.post('/proposals', fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      const newId = res.data.id;

      // Save categories if any selected
      if (categoryIds.length > 0) {
        api.put(`/categories/proposal/${newId}`, { category_ids: categoryIds }).catch(() => {});
      }

      toast.success(action === 'submit' ? 'Proposal submitted!' : 'Draft saved.');
      navigate(`/proposals/${newId}`);
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save proposal.');
    } finally { setSaving(false); }
  };

  const inputStyle = { width: '100%' };

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Submit Research Proposal</h1>
          <p className="content__subtitle">Fill in the details below. All fields marked * are required.</p>
        </div>
      </div>

      <FlashMessage type="danger" message={error} onClose={() => setError('')} />

      <form onSubmit={e => handleSubmit(e, 'submit')}>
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

            {/* Documents */}
            <div className="card" style={{ padding: 'var(--space-6)' }}>
              <h3 className="card__title" style={{ marginBottom: 'var(--space-5)' }}>Supporting Documents</h3>
              <div style={{ border: '2px dashed var(--border-color)', borderRadius: 'var(--radius-lg)', padding: 'var(--space-8)', textAlign: 'center' }}>
                <i className="fas fa-cloud-arrow-up" style={{ fontSize: '2rem', color: 'var(--text-muted)', display: 'block', marginBottom: 'var(--space-3)' }} />
                <p style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)', marginBottom: 'var(--space-3)' }}>PDF, Word, Excel, PowerPoint — max 10MB each</p>
                <label className="btn btn--ghost btn--sm" style={{ cursor: 'pointer' }}>
                  <i className="fas fa-folder-open" /> Browse Files
                  <input type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx" style={{ display: 'none' }} onChange={e => setFiles(Array.from(e.target.files))} />
                </label>
                {files.length > 0 && (
                  <div style={{ marginTop: 'var(--space-4)', display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
                    {files.map((f, i) => (
                      <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
                        <i className="fas fa-file" style={{ color: 'var(--color-primary)' }} /> {f.name}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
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

            {/* Categories */}
            <div className="card" style={{ padding: 'var(--space-5)' }}>
              <h3 className="card__title" style={{ marginBottom: 'var(--space-4)' }}>
                <i className="fas fa-tags" style={{ marginRight: 6, color: 'var(--color-primary)' }} />
                Research Categories
              </h3>
              <CategorySelector
                selected={categoryIds}
                onChange={setCategoryIds}
                max={3}
              />
            </div>

            {/* Action buttons */}
            <div className="card" style={{ padding: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              <button type="submit" className="btn btn--primary" disabled={saving} style={{ justifyContent: 'center' }}>
                {saving ? <><i className="fas fa-spinner fa-spin" /> Submitting…</> : <><i className="fas fa-paper-plane" /> Submit Proposal</>}
              </button>
              <button type="button" className="btn btn--ghost" disabled={saving} style={{ justifyContent: 'center' }} onClick={e => handleSubmit(e, 'draft')}>
                <i className="fas fa-floppy-disk" /> Save as Draft
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => navigate('/proposals')} style={{ justifyContent: 'center' }}>
                <i className="fas fa-times" /> Cancel
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
}
