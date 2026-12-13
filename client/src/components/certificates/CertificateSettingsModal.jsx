import { useState, useEffect } from 'react';
import Modal from '../ui/Modal.jsx';
import DocxPreview from './DocxPreview.jsx';
import { certificatesApi } from '../../api/certificatesApi';
import { useToast } from '../ui/Toast.jsx';
import { CERTIFICATE_TYPES, CERTIFICATE_TYPE_MAP } from './certificateTypes.js';

const EMPTY_TEMPLATE = { path: null, name: null };

export default function CertificateSettingsModal({ open, onClose, onUpdated }) {
  const toast = useToast();
  const [form, setForm] = useState({
    director_name: '',
    director_title: '',
    head_of_research_name: '',
    head_of_research_title: '',
    pickup_location: '',
  });
  const [templates, setTemplates] = useState({});
  const [activeType, setActiveType] = useState('published');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [error, setError] = useState('');
  // Warnings belong to the upload that raised them, so each type keeps its own.
  const [warnings, setWarnings] = useState({});
  const [placeholders, setPlaceholders] = useState([]);
  const [preview, setPreview] = useState(null); // { type, data } | null
  const [previewLoading, setPreviewLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError('');
    setWarnings({});
    setPreview(null);
    setSelectedFile(null);
    certificatesApi
      .getSettings()
      .then((res) => {
        if (res.data?.data) {
          const { placeholders: keys = [], templates: saved = {}, types: _types, ...settings } = res.data.data;
          setForm(settings);
          setTemplates(saved);
          setPlaceholders(keys);
        }
      })
      .catch((err) => {
        setError('Failed to load certificate settings.');
        console.error(err);
      })
      .finally(() => setLoading(false));
  }, [open]);

  const activeTemplate = templates[activeType] || EMPTY_TEMPLATE;
  const activeLabel = CERTIFICATE_TYPE_MAP[activeType].label;
  const activeIsDocx = /\.docx$/i.test(activeTemplate.path || '');

  const switchType = (type) => {
    setActiveType(type);
    setSelectedFile(null);
    setPreview(null);
    setError('');
  };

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

    const type = activeType;
    setUploading(true);
    setError('');

    try {
      const data = new FormData();
      data.append('template', selectedFile);

      const res = await certificatesApi.uploadTemplate(type, data);
      toast.success(`${CERTIFICATE_TYPE_MAP[type].label} template uploaded successfully!`);
      setTemplates((prev) => ({ ...prev, [type]: { path: res.data.file_path, name: res.data.file_name } }));
      // The upload succeeded but the document may still have problems worth
      // fixing — an unrecognised placeholder, or a blank used twice.
      setWarnings((prev) => ({ ...prev, [type]: res.data.warnings || [] }));
      setSelectedFile(null);
      setPreview(null);
      if (onUpdated) onUpdated();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to upload template file.');
    } finally {
      setUploading(false);
    }
  };

  const handleClearTemplate = async () => {
    const type = activeType;
    setUploading(true);
    setError('');
    try {
      await certificatesApi.clearTemplate(type);
      toast.success(`${CERTIFICATE_TYPE_MAP[type].label} template removed. Those certificates use the standard RMEO layout.`);
      setTemplates((prev) => ({ ...prev, [type]: EMPTY_TEMPLATE }));
      setWarnings((prev) => ({ ...prev, [type]: [] }));
      setPreview(null);
      if (onUpdated) onUpdated();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to remove the template.');
    } finally {
      setUploading(false);
    }
  };

  const handleTogglePreview = async () => {
    if (preview?.type === activeType) {
      setPreview(null);
      return;
    }
    setPreviewLoading(true);
    setError('');
    try {
      // Uploaded files are served under /uploads, not /api, with the same session cookie.
      const res = await fetch(`/${activeTemplate.path}`, { credentials: 'same-origin' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setPreview({ type: activeType, data: await res.arrayBuffer() });
    } catch (err) {
      console.error(err);
      setError('The template file could not be loaded for preview.');
    } finally {
      setPreviewLoading(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Research Certificate Settings & Template Customization"
      size="xl"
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

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 'var(--space-4)' }}>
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

          {/* Per-type Template Section (.docx or .pdf) */}
          <div className="card" style={{ padding: 'var(--space-4)', background: 'var(--bg-body)' }}>
            <h4 style={{ fontSize: 'var(--text-sm)', fontWeight: 700, margin: '0 0 var(--space-2)', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <i className="fas fa-file-word" style={{ color: '#2563EB' }} />
              Certificate Templates (one Word document per certificate type)
            </h4>

            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', margin: '0 0 var(--space-3)', lineHeight: 1.5 }}>
              Upload the office&rsquo;s Word form (<code>.docx</code>) for each type. Type a placeholder in square
              brackets wherever a detail belongs, as the EVSU forms already do &mdash; for example{' '}
              <code>[Name]</code>, <code>[Title]</code>, <code>[Month and Year]</code>. Everything else in the
              document (header table, logo, fonts, spacing) is kept exactly as designed. A PDF can also be uploaded,
              but it is shown as supplied with no details merged in.
            </p>

            {/* One dropdown instead of a tab strip, matching the other hubs. Each
                option says whether its type has a template, since an <option>
                cannot carry the check icon the tabs used. */}
            <div className="cluster" style={{ gap: 12, marginBottom: 'var(--space-4)', alignItems: 'center' }}>
              <span style={{
                fontSize: 'var(--text-xs)', fontWeight: 700, letterSpacing: '0.06em',
                textTransform: 'uppercase', color: 'var(--text-muted)',
              }}>
                <i className={`fas ${CERTIFICATE_TYPE_MAP[activeType].icon}`} style={{ marginRight: 8 }} />
                Certificate Type
              </span>
              <div style={{ flexBasis: '16rem', maxWidth: '20rem' }}>
                <select
                  className="form-select"
                  aria-label="Certificate type"
                  value={activeType}
                  onChange={(e) => switchType(e.target.value)}
                >
                  {CERTIFICATE_TYPES.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}{templates[t.key]?.path ? ' — template uploaded' : ''}
                    </option>
                  ))}
                </select>
              </div>
              {templates[activeType]?.path ? (
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-success)', fontWeight: 600 }}>
                  <i className="fas fa-circle-check" style={{ marginRight: 4 }} /> Template uploaded
                </span>
              ) : (
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                  Using the standard RMEO layout
                </span>
              )}
            </div>

            {warnings[activeType]?.length > 0 && (
              <div
                className="alert alert--warning"
                style={{ fontSize: 'var(--text-xs)', padding: 'var(--space-3)', marginBottom: 'var(--space-3)' }}
              >
                <i className="fas fa-triangle-exclamation" style={{ marginRight: 8 }} />
                {warnings[activeType].map((w, i) => <div key={i}>{w}</div>)}
              </div>
            )}

            {activeTemplate.path ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 'var(--space-3)',
                  padding: 'var(--space-3)',
                  borderRadius: 'var(--radius-md)',
                  background: 'rgba(37, 99, 235, 0.08)',
                  border: '1px solid rgba(37, 99, 235, 0.2)',
                  marginBottom: 'var(--space-3)',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                  <i className={`fas ${activeIsDocx ? 'fa-file-word' : 'fa-file-pdf'}`} style={{ color: '#2563EB', fontSize: '1.2rem' }} />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--text-primary)' }}>
                      Active {activeLabel} Template:
                    </div>
                    <div style={{ fontSize: 'var(--text-sm)', color: '#2563EB', fontWeight: 600, overflowWrap: 'anywhere' }}>
                      {activeTemplate.name}
                    </div>
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                  {activeIsDocx && (
                    <button
                      type="button"
                      className="btn btn--sm btn--secondary"
                      onClick={handleTogglePreview}
                      disabled={previewLoading}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                    >
                      <i className={`fas ${previewLoading ? 'fa-circle-notch fa-spin' : preview?.type === activeType ? 'fa-eye-slash' : 'fa-eye'}`} />
                      {preview?.type === activeType ? 'Hide Preview' : 'Preview'}
                    </button>
                  )}
                  <a
                    href={`/${activeTemplate.path}`}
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
                    title={`Go back to the standard RMEO layout for ${activeLabel} certificates`}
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
                No {activeLabel} template uploaded yet. {activeLabel} certificates use the standard RMEO layout.
              </div>
            )}

            {preview?.type === activeType && (
              <div style={{ marginBottom: 'var(--space-3)' }}>
                <DocxPreview data={preview.data} />
              </div>
            )}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-3)', alignItems: 'center' }}>
              <input
                type="file"
                accept=".docx,.pdf"
                id="template-upload-input"
                style={{ display: 'none' }}
                onChange={(e) => { setSelectedFile(e.target.files?.[0] || null); e.target.value = ''; }}
              />
              <button
                type="button"
                className="btn btn--secondary btn--sm"
                onClick={() => document.getElementById('template-upload-input')?.click()}
                disabled={uploading}
              >
                <i className="fas fa-upload" style={{ marginRight: 6 }} />
                {selectedFile ? selectedFile.name : `Choose ${activeLabel} .docx or .pdf`}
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
                  {uploading ? 'Uploading...' : `Upload as ${activeLabel} Template`}
                </button>
              )}
            </div>

            {placeholders.length > 0 && (
              <details style={{ marginTop: 'var(--space-4)' }}>
                <summary style={{ cursor: 'pointer', fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--color-primary)' }}>
                  Available placeholders ({placeholders.length})
                </summary>
                <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', margin: 'var(--space-2) 0' }}>
                  Capital letters and a hint inside the brackets, such as <code>[Purpose (e.g., IPCR)]</code>, are fine.
                  A field the certificate&rsquo;s record does not have prints blank. Templates using the older{' '}
                  <code>{'{{snake_case}}'}</code> names keep working.
                </p>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))',
                    gap: '4px var(--space-4)',
                    fontSize: 'var(--text-xs)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {placeholders.map((p) => (
                    <div key={p.key}>
                      <code>{`[${p.tag}]`}</code> — {p.label}
                    </div>
                  ))}
                </div>
              </details>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
