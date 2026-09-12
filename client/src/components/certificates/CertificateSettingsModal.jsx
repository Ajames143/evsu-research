import { useState, useEffect } from 'react';
import Modal from '../ui/Modal.jsx';
import { certificatesApi } from '../../api/certificatesApi';
import { useToast } from '../ui/Toast.jsx';

export default function CertificateSettingsModal({ open, onClose, onUpdated }) {
  const toast = useToast();
  const [form, setForm] = useState({
    director_name: '',
    director_title: '',
    head_of_research_name: '',
    head_of_research_title: '',
    pickup_location: '',
    custom_template_name: '',
    custom_template_path: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState([]);
  const [placeholders, setPlaceholders] = useState([]);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError('');
    setWarnings([]);
    certificatesApi
      .getSettings()
      .then((res) => {
        if (res.data?.data) {
          const { placeholders: keys = [], ...settings } = res.data.data;
          setForm(settings);
          setPlaceholders(keys);
        }
      })
      .catch((err) => {
        setError('Failed to load certificate settings.');
        console.error(err);
      })
      .finally(() => setLoading(false));
  }, [open]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');

    try {
      await certificatesApi.updateSettings({
        director_name: form.director_name,
        director_title: form.director_title,
        head_of_research_name: form.head_of_research_name,
        head_of_research_title: form.head_of_research_title,
        pickup_location: form.pickup_location,
      });
      toast.success('Certificate signatories and settings saved successfully.');
      if (onUpdated) onUpdated();
      onClose();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save certificate settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadTemplate = async (e) => {
    e.preventDefault();
    if (!selectedFile) return;

    setUploading(true);
    setError('');

    try {
      const data = new FormData();
      data.append('template', selectedFile);

      const res = await certificatesApi.uploadTemplate(data);
      toast.success('Certificate template uploaded successfully!');
      setForm((prev) => ({
        ...prev,
        custom_template_path: res.data.file_path,
        custom_template_name: res.data.file_name,
      }));
      // The upload succeeded but the document may still have problems worth
      // fixing — an unrecognised placeholder, or no verification ID at all.
      setWarnings(res.data.warnings || []);
      setSelectedFile(null);
      if (onUpdated) onUpdated();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to upload template file.');
    } finally {
      setUploading(false);
    }
  };

  const handleClearTemplate = async () => {
    setUploading(true);
    setError('');
    try {
      await certificatesApi.clearTemplate();
      toast.success('Custom template removed. New certificates use the standard RMEO layout.');
      setForm((prev) => ({ ...prev, custom_template_path: '', custom_template_name: '' }));
      setWarnings([]);
      if (onUpdated) onUpdated();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to remove the custom template.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Research Certificate Settings & Template Customization"
      size="lg"
      footer={(
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--space-3)' }}>
          <button type="button" className="btn btn--secondary" onClick={onClose} disabled={saving || uploading}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={handleSaveSettings}
            disabled={saving || loading}
          >
            {saving ? 'Saving...' : 'Save Signatories & Settings'}
          </button>
        </div>
      )}
    >
      {loading ? (
        <div style={{ padding: 'var(--space-8)', textAlign: 'center' }}>
          <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-5)' }}>
          {error && (
            <div className="alert alert--danger" style={{ fontSize: 'var(--text-sm)' }}>
              <i className="fas fa-circle-exclamation" style={{ marginRight: 8 }} />
              {error}
            </div>
          )}

          {/* Signatories Configuration Section */}
          <div className="card" style={{ padding: 'var(--space-4)', background: 'var(--bg-body)' }}>
            <h4 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, margin: '0 0 var(--space-3)', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <i className="fas fa-signature" style={{ color: 'var(--color-primary)' }} />
              Official Certificate Signatories
            </h4>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)' }}>
              {/* Head of Research */}
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 6 }}>
                  Head of Research
                </div>
                <div className="form-group" style={{ marginBottom: 'var(--space-2)' }}>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Official Full Name</label>
                  <input
                    type="text"
                    className="form-control"
                    name="head_of_research_name"
                    value={form.head_of_research_name || ''}
                    onChange={handleChange}
                    placeholder="e.g. James Pedrera, M.Sc."
                    required
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Designation / Title</label>
                  <input
                    type="text"
                    className="form-control"
                    name="head_of_research_title"
                    value={form.head_of_research_title || ''}
                    onChange={handleChange}
                    placeholder="e.g. Head of Research / Research Coordinator"
                    required
                  />
                </div>
              </div>

              {/* RMEO Director */}
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: 6 }}>
                  Director, RMEO
                </div>
                <div className="form-group" style={{ marginBottom: 'var(--space-2)' }}>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Official Full Name</label>
                  <input
                    type="text"
                    className="form-control"
                    name="director_name"
                    value={form.director_name || ''}
                    onChange={handleChange}
                    placeholder="e.g. Roseanna H. Refuerzo, Ph.D."
                    required
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label" style={{ fontSize: '0.75rem' }}>Designation / Title</label>
                  <input
                    type="text"
                    className="form-control"
                    name="director_title"
                    value={form.director_title || ''}
                    onChange={handleChange}
                    placeholder="e.g. Director, Research Monitoring and Evaluation Office"
                    required
                  />
                </div>
              </div>
            </div>

            {/* Pickup Location */}
            <div className="form-group" style={{ marginTop: 'var(--space-4)', marginBottom: 0 }}>
              <label className="form-label">
                Default Pickup Location (Indicated to Faculty upon generation)
              </label>
              <input
                type="text"
                className="form-control"
                name="pickup_location"
                value={form.pickup_location || ''}
                onChange={handleChange}
                placeholder="e.g. Research, Monitoring and Evaluation Office (RMEO), Admin Bldg., EVSU Main Campus"
              />
            </div>
          </div>

          {/* Custom Template Upload Section (.docx or .pdf) */}
          <div className="card" style={{ padding: 'var(--space-4)', background: 'var(--bg-body)' }}>
            <h4 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, margin: '0 0 var(--space-2)', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <i className="fas fa-file-word" style={{ color: '#2563EB' }} />
              Customize Certificate Format (Upload Word Document or PDF)
            </h4>

            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', margin: '0 0 var(--space-3)', lineHeight: 1.5 }}>
              Upload a Microsoft Word template (<code>.docx</code>) to change the certificate layout. Write the
              certificate as you want it printed and type a placeholder wherever a detail belongs — each one is
              replaced with this certificate&rsquo;s own values when it is viewed or printed. A PDF (<code>.pdf</code>)
              can also be uploaded, but a PDF carries a fixed layout, so it is shown exactly as supplied and no
              details are merged into it.
            </p>

            {placeholders.length > 0 && (
              <details style={{ marginBottom: 'var(--space-3)' }}>
                <summary style={{ cursor: 'pointer', fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--color-primary)' }}>
                  Available placeholders ({placeholders.length})
                </summary>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                    gap: '4px var(--space-4)',
                    marginTop: 'var(--space-2)',
                    fontSize: 'var(--text-xs)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {placeholders.map((p) => (
                    <div key={p.key}>
                      <code>{`{{${p.key}}}`}</code> — {p.label}
                    </div>
                  ))}
                </div>
              </details>
            )}

            {warnings.length > 0 && (
              <div
                className="alert alert--warning"
                style={{ fontSize: 'var(--text-xs)', padding: 'var(--space-3)', marginBottom: 'var(--space-3)' }}
              >
                <i className="fas fa-triangle-exclamation" style={{ marginRight: 8 }} />
                {warnings.map((w, i) => <div key={i}>{w}</div>)}
              </div>
            )}

            {form.custom_template_name ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: 'var(--space-3)',
                  borderRadius: 'var(--radius-md)',
                  background: 'rgba(37, 99, 235, 0.08)',
                  border: '1px solid rgba(37, 99, 235, 0.2)',
                  marginBottom: 'var(--space-3)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <i className="fas fa-file-lines" style={{ color: '#2563EB', fontSize: '1.2rem' }} />
                  <div>
                    <div style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--text-primary)' }}>
                      Active Custom Template:
                    </div>
                    <div style={{ fontSize: 'var(--text-sm)', color: '#2563EB', fontWeight: 600 }}>
                      {form.custom_template_name}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 'var(--space-2)' }}>
                  <a
                    href={`/${form.custom_template_path}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn--sm btn--secondary"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                  >
                    <i className="fas fa-download" />
                    Download
                  </a>
                  <button
                    type="button"
                    className="btn btn--sm btn--ghost"
                    onClick={handleClearTemplate}
                    disabled={uploading}
                    style={{ color: 'var(--color-danger)', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    title="Go back to the standard RMEO layout for new certificates"
                  >
                    <i className="fas fa-rotate-left" />
                    Use standard layout
                  </button>
                </div>
              </div>
            ) : (
              <div
                style={{
                  padding: 'var(--space-3)',
                  borderRadius: 'var(--radius-md)',
                  background: 'var(--bg-hover)',
                  border: '1px dashed var(--border-color)',
                  fontSize: 'var(--text-xs)',
                  color: 'var(--text-muted)',
                  marginBottom: 'var(--space-3)',
                }}
              >
                No custom file uploaded yet. The default official EVSU RMEO high-resolution certificate format is active.
              </div>
            )}

            <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
              <input
                type="file"
                accept=".docx,.pdf,.doc"
                id="template-upload-input"
                style={{ display: 'none' }}
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              />
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => document.getElementById('template-upload-input')?.click()}
                disabled={uploading}
              >
                <i className="fas fa-upload" style={{ marginRight: 6 }} />
                {selectedFile ? selectedFile.name : 'Choose .docx or .pdf File'}
              </button>

              {selectedFile && (
                <button
                  type="button"
                  className="btn btn--primary btn--sm"
                  onClick={handleUploadTemplate}
                  disabled={uploading}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                >
                  {uploading ? <i className="fas fa-circle-notch fa-spin" /> : <i className="fas fa-cloud-arrow-up" />}
                  {uploading ? 'Uploading...' : 'Upload Template'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}
