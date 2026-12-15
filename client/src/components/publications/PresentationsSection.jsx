import { useState, useEffect, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { disseminationApi } from '../../api/disseminationApi';
import { proposalsApi } from '../../api/proposalsApi';
import { useFetch } from '../../hooks/useFetch.js';
import { useFilters } from '../../hooks/useFilters.js';
import FilterBar from '../ui/FilterBar.jsx';
import Modal from '../ui/Modal.jsx';
import VerificationBadge from '../ui/VerificationBadge.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import { formatDate } from '../../utils/helpers.js';
import { useLiveRefresh } from '../../hooks/useLiveRefresh.js';
import {
  PRESENTATION_TYPES, PRESENTATION_TYPE_COLORS, PRESENTATION_DOC_TYPES, CONFERENCE_STATUSES,
  PRESENTATION_COMBINED_DOC, presentationDocLabel,
} from '../../utils/constants.js';

// A distinct glyph per document slot so the four icons in the table's
// Documents column read apart at a glance, not only on hover (the title
// tooltip already names them, but that's invisible until you hover/tap).
const DOC_TYPE_ICONS = {
  abstract:         'fa-file-lines',
  acceptance:       'fa-envelope-open-text',
  travel_authority: 'fa-plane-departure',
  certificate:      'fa-award',
  [PRESENTATION_COMBINED_DOC.key]: 'fa-file-zipper',
};

const PRESENTATION_FILTERS = [
  { key: 'search', type: 'search', label: 'Search presentations', placeholder: 'Search by title, presenter, conference, or organizer' },
];

/**
 * Conference presentations — the "Presentation" leg of Publication,
 * Commercialization and Presentation.
 *
 * These are dissemination_records of type conference_presentation, which is why
 * this talks to /dissemination rather than to a route of its own. They are
 * split out of the Dissemination tab (which keeps patents, citations and media
 * coverage) because a presentation asks for more than the generic record does:
 * its reach, its organizer, and the four documents behind it.
 *
 * `venue_or_outlet` is the title of the conference — that is what the column
 * already held for these rows, so it is labelled rather than duplicated.
 */

const emptyForm = {
  title: '',
  proposal_id: '',
  presentation_type: 'regional',
  conference_status: 'presented',
  venue_or_outlet: '',
  organizer: '',
  event_date: '',
  url: '',
  description: '',
};

const DOC_KEYS = Object.keys(PRESENTATION_DOC_TYPES);
const COMBINED_KEY = PRESENTATION_COMBINED_DOC.key;
const ALL_DOC_KEYS = [...DOC_KEYS, COMBINED_KEY];

/** No file staged in any slot. */
const emptyFiles = () => Object.fromEntries(ALL_DOC_KEYS.map(k => [k, null]));

function TypeBadge({ type }) {
  const style = PRESENTATION_TYPE_COLORS[type] || PRESENTATION_TYPE_COLORS.regional;
  return (
    <span style={{
      background: style.bg, color: style.color,
      padding: '3px 10px', borderRadius: 999,
      fontSize: 'var(--text-xs)', fontWeight: 600, whiteSpace: 'nowrap',
    }}>
      {PRESENTATION_TYPES[type] || 'Unspecified'}
    </span>
  );
}

/**
 * One document slot inside the form — one of the four, or the combined packet:
 * either the PDF already on file, the one staged for upload, or an empty picker.
 */
function DocumentSlot({ docKey, existing, staged, onStage, onRemoveExisting, disabled }) {
  const inputRef = useRef(null);

  return (
    <div className="form-group" style={{ flex: 1, minWidth: 220 }}>
      <label className="form-label">{presentationDocLabel(docKey)}</label>

      {existing && !staged ? (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 'var(--space-2)',
          border: '1px solid var(--border-color, #E5E7EB)', borderRadius: 8,
          padding: '8px 10px', fontSize: 'var(--text-sm)',
        }}>
          <i className="fas fa-file-pdf" style={{ color: 'var(--color-danger)' }} />
          <a href={`/${existing.file_path}`} target="_blank" rel="noreferrer"
             style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
             title={existing.file_name}>
            {existing.file_name}
          </a>
          <button type="button" className="btn btn--ghost btn--icon btn--sm" title="Replace"
                  disabled={disabled} onClick={() => inputRef.current?.click()}>
            <i className="fas fa-rotate" />
          </button>
          <button type="button" className="btn btn--ghost btn--icon btn--sm" title="Remove"
                  style={{ color: 'var(--color-danger)' }}
                  disabled={disabled} onClick={() => onRemoveExisting(existing)}>
            <i className="fas fa-trash-alt" />
          </button>
        </div>
      ) : staged ? (
        <div style={{
          display: 'flex', alignItems: 'center', gap: 'var(--space-2)',
          border: '1px solid var(--color-success, #16A34A)', borderRadius: 8,
          padding: '8px 10px', fontSize: 'var(--text-sm)',
        }}>
          <i className="fas fa-file-arrow-up" style={{ color: 'var(--color-success)' }} />
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {staged.name}
          </span>
          <button type="button" className="btn btn--ghost btn--icon btn--sm" title="Clear"
                  disabled={disabled} onClick={() => onStage(docKey, null)}>
            <i className="fas fa-times" />
          </button>
        </div>
      ) : (
        <button type="button" className="btn btn--ghost btn--sm"
                style={{ width: '100%', justifyContent: 'center' }}
                disabled={disabled} onClick={() => inputRef.current?.click()}>
          <i className="fas fa-upload" /> Upload PDF
        </button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        style={{ display: 'none' }}
        onChange={(e) => {
          onStage(docKey, e.target.files?.[0] || null);
          // Clear the input so re-picking the same file still fires onChange.
          e.target.value = '';
        }}
      />
    </div>
  );
}

export default function PresentationsSection({ user }) {
  const canWrite = ['admin', 'coordinator', 'faculty'].includes(user?.role);
  const isManager = ['admin', 'coordinator'].includes(user?.role);
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedProposalId = searchParams.get('proposal_id');

  const filters = useFilters({ search: 'text' });
  const searchTerm = filters.values.search;
  const { data, loading, error, refetch: fetchRecords, refresh: refreshRecords } = useFetch('/dissemination', {
    type: 'conference_presentation',
    per_page: 100,
    ...(requestedProposalId ? { proposal_id: requestedProposalId } : {}),
    ...filters.filterParams,
  });
  const records = data?.data ?? [];
  // Another account added, edited, verified or returned a presentation.
  useLiveRefresh(['presentation', 'verification'], () => refreshRecords?.());
  const [proposals, setProposals] = useState([]);
  const [actionError, setActionError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [files, setFiles] = useState(emptyFiles);
  // 'separate' = the four slots; 'combined' = one PDF holding all four.
  const [docMode, setDocMode] = useState('separate');
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [confirmTarget, setConfirmTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!canWrite) return;
    proposalsApi.list({ per_page: 200 })
      .then(r => setProposals(r.data.data || []))
      .catch(() => setProposals([]));
  }, [canWrite]);

  const upd = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));
  const stageFile = (k, file) => setFiles(f => ({ ...f, [k]: file }));

  /**
   * Switching arrangements drops whatever was staged under the other one, so a
   * file picked and then abandoned never rides along with the save.
   */
  const selectDocMode = (mode) => {
    setDocMode(mode);
    setFiles(f => {
      const dropped = mode === 'combined' ? DOC_KEYS : [COMBINED_KEY];
      return { ...f, ...Object.fromEntries(dropped.map(k => [k, null])) };
    });
  };

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFiles(emptyFiles());
    setDocMode('separate');
    setFormError('');
    setModalOpen(true);
  };

  useEffect(() => {
    if (searchParams.get('new') === '1' || searchParams.get('create') === '1') {
      const propId = searchParams.get('proposal_id');
      const propTitle = searchParams.get('title');
      setEditing(null);
      setForm({
        ...emptyForm,
        ...(propId ? { proposal_id: propId } : {}),
        ...(propTitle ? { title: propTitle } : {}),
      });
      setFiles(emptyFiles());
      setDocMode('separate');
      setFormError('');
      setModalOpen(true);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('new');
      nextParams.delete('create');
      nextParams.delete('proposal_id');
      nextParams.delete('title');
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const openEdit = (rec) => {
    setEditing(rec);
    setForm({
      title: rec.title || '',
      proposal_id: rec.proposal_id ?? '',
      presentation_type: rec.presentation_type || '',
      conference_status: rec.conference_status || 'presented',
      venue_or_outlet: rec.venue_or_outlet || '',
      organizer: rec.organizer || '',
      // <input type="date"> only accepts YYYY-MM-DD, so trim the time the API sends.
      event_date: rec.event_date ? rec.event_date.slice(0, 10) : '',
      url: rec.url || '',
      description: rec.description || '',
    });
    setFiles(emptyFiles());
    // Open on whichever arrangement the record was filed under.
    setDocMode((rec.documents || []).some(d => d.doc_type === COMBINED_KEY) ? 'combined' : 'separate');
    setFormError('');
    setModalOpen(true);
  };

  // Auto-open the edit modal when arriving with ?edit=<id> (e.g. from Research Update)
  useEffect(() => {
    const editId = searchParams.get('edit');
    if (!editId || records.length === 0) return;
    const rec = records.find(r => String(r.id) === editId);
    if (!rec) return;
    openEdit(rec);
    const next = new URLSearchParams(searchParams);
    next.delete('edit');
    setSearchParams(next, { replace: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [records, searchParams.toString()]);

  const fromUpdate = searchParams.get('from') === 'update';

  /** The documents already on file for the record being edited, by slot. */
  const existingDocs = Object.fromEntries(
    (editing?.documents || []).map(d => [d.doc_type, d])
  );

  /**
   * Documents need a record to hang off, so a create is two requests: the row
   * first, then the PDFs staged in the form against the id it comes back with.
   */
  const uploadStaged = async (recordId) => {
    const staged = ALL_DOC_KEYS.filter(k => files[k]);
    if (!staged.length) return;

    const fd = new FormData();
    for (const k of staged) fd.append(k, files[k]);
    await disseminationApi.uploadDocuments(recordId, fd);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.title.trim()) { setFormError('Title of the paper is required.'); return; }
    if (!form.presentation_type) { setFormError('Select a presentation type.'); return; }

    setSaving(true);
    try {
      const payload = {
        ...form,
        proposal_id: form.proposal_id ? Number(form.proposal_id) : null,
        title: form.title.trim(),
        type: 'conference_presentation',
      };

      let recordId;
      if (editing) {
        await disseminationApi.update(editing.id, payload);
        recordId = editing.id;
      } else {
        const r = await disseminationApi.create(payload);
        recordId = r.data.id;
      }
      await uploadStaged(recordId);

      setModalOpen(false);
      fetchRecords();
    } catch (err) {
      setFormError(err.response?.data?.error || 'Failed to save presentation.');
    } finally { setSaving(false); }
  };

  /**
   * Removing a document is immediate rather than staged: it is a deletion, and
   * pretending it could be undone by cancelling the form would be a lie.
   */
  const removeExisting = async (doc) => {
    if (!editing) return;
    setFormError('');
    try {
      await disseminationApi.removeDocument(editing.id, doc.id);
      const documents = (editing.documents || []).filter(d => d.id !== doc.id);
      setEditing({ ...editing, documents });
      fetchRecords();
    } catch (err) {
      setFormError(err.response?.data?.error || 'Failed to remove document.');
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await disseminationApi.remove(confirmTarget.id);
      setConfirmTarget(null);
      fetchRecords();
    } catch (err) {
      setActionError(err.response?.data?.error || 'Failed to delete presentation.');
    } finally { setDeleting(false); }
  };

  const mayModify = (rec) => isManager || rec.instructor_id === user?.instructor_id;

  return (
    <>
      {/* Research Update context banner */}
      {fromUpdate && (
        <div style={{
          marginBottom: 16, padding: '10px 16px', borderRadius: 8,
          background: 'linear-gradient(90deg, #fffbeb, #fef3c7)',
          border: '1px solid #fcd34d',
          display: 'flex', alignItems: 'center', gap: 12,
          fontSize: '0.82rem', color: '#92400e',
        }}>
          <i className="fas fa-rotate-left" style={{ color: '#d97706' }} />
          <span style={{ flex: 1 }}>
            <strong>Research Update — </strong>
            Edit this record, then go back and mark it as <strong>Updated</strong>.
          </span>
          <Link
            to="/my-update"
            className="btn btn--sm btn--ghost"
            style={{ color: '#b45309', border: '1px solid #f59e0b', whiteSpace: 'nowrap' }}
          >
            <i className="fas fa-arrow-left" /> Back to Research Update
          </Link>
        </div>
      )}

      {(error || actionError) && <div className="alert alert--danger" role="alert" style={{ marginBottom: 20 }}>{error || actionError}</div>}

      <FilterBar
        fields={PRESENTATION_FILTERS}
        filters={filters}
        actions={canWrite && (
          <button type="button" className="btn btn--primary" onClick={openCreate}>
            <i className="fas fa-plus" /> Add Presentation
          </button>
        )}
      />

      {error ? null : loading ? (
        <div className="card" style={{ padding: 'var(--space-8)', textAlign: 'center' }}>
          <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
        </div>
      ) : records.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <i className="fas fa-microphone-lines empty-state__icon" />
            <h3 className="empty-state__title">{searchTerm ? 'No matching presentations' : 'No conference presentations'}</h3>
            <p className="empty-state__body">
              {searchTerm
                ? 'Try a different search term or clear the search.'
                : 'Record a paper once it has been presented, and file the abstract, acceptance, travel authority and certificate against it.'}
            </p>
          </div>
        </div>
      ) : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table className="table" style={{ minWidth: 960 }}>
              <thead>
                <tr>
                  <th style={{ paddingLeft: 20, paddingRight: 8, width: 36 }}>#</th>
                  <th>Title</th>
                  <th>Level</th>
                  <th>Status</th>
                  <th>Conference</th>
                  <th>Organizer</th>
                  <th>Date</th>
                  <th>Documents</th>
                  <th>Verification</th>
                  {canWrite && <th style={{ width: 80 }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {records.map((rec, i) => {
                  const onFile = Object.fromEntries((rec.documents || []).map(d => [d.doc_type, d]));
                  const docKeys = onFile[COMBINED_KEY] ? [COMBINED_KEY] : DOC_KEYS;
                  return (
                    <tr key={rec.id}>
                      <td style={{ paddingLeft: 20, paddingRight: 8, color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}>
                        {i + 1}
                      </td>
                      <td style={{ maxWidth: 280 }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.3 }}>
                          {rec.url ? (
                            <a href={rec.url} target="_blank" rel="noopener noreferrer"
                               style={{ color: 'var(--color-primary)' }}>
                              {rec.title}
                            </a>
                          ) : rec.title}
                        </div>
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
                          {rec.first_name} {rec.last_name}
                        </div>
                        {rec.proposal_title && (
                          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-primary)', marginTop: 3, display: 'flex', alignItems: 'center', gap: 4 }}>
                            <i className="fas fa-link" style={{ fontSize: '0.65rem' }} />
                            <span style={{ fontWeight: 500 }}>{rec.proposal_title}</span>
                          </div>
                        )}
                        {rec.description && (
                          <div style={{
                            fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 3,
                            maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                          }} title={rec.description}>
                            {rec.description}
                          </div>
                        )}
                      </td>
                      <td><TypeBadge type={rec.presentation_type} /></td>
                      <td style={{ fontSize: 'var(--text-xs)', fontWeight: 600, whiteSpace: 'nowrap',
                        color: ['presented', 'published_in_proceedings'].includes(rec.conference_status || 'presented') ? 'var(--color-success)' : 'var(--color-warning)' }}>
                        {CONFERENCE_STATUSES[rec.conference_status || 'presented']}
                      </td>
                      <td style={{ fontSize: 'var(--text-sm)', maxWidth: 220 }}>
                        {rec.venue_or_outlet ? (
                          <span style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{rec.venue_or_outlet}</span>
                        ) : '—'}
                      </td>
                      <td style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', maxWidth: 160 }}>
                        {rec.organizer || '—'}
                      </td>
                      <td style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                        {rec.event_date ? formatDate(rec.event_date) : '—'}
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          {docKeys.map(k => {
                            const doc = onFile[k];
                            return doc ? (
                              <a key={k} href={`/${doc.file_path}`} target="_blank" rel="noreferrer"
                                 className="btn btn--ghost btn--icon btn--sm" title={presentationDocLabel(k)}
                                 style={{ color: 'var(--color-danger)' }}>
                                <i className={`fas ${DOC_TYPE_ICONS[k] || 'fa-file-pdf'}`} />
                              </a>
                            ) : (
                              <span key={k} title={`Missing: ${presentationDocLabel(k)}`}
                                    style={{
                                      width: 28, height: 28, display: 'inline-flex',
                                      alignItems: 'center', justifyContent: 'center',
                                      borderRadius: 6, fontSize: 'var(--text-xs)',
                                      color: 'var(--text-muted)', background: 'var(--bg-tertiary)',
                                    }}>
                                <i className={`fas ${DOC_TYPE_ICONS[k] || 'fa-file'}`} style={{ opacity: 0.4 }} />
                              </span>
                            );
                          })}
                        </div>
                      </td>
                      <td><VerificationBadge record={rec} /></td>
                      {canWrite && (
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            {mayModify(rec) && (
                              <button className="btn btn--warning btn--icon btn--sm" title="Edit" onClick={() => openEdit(rec)}>
                                <i className="fas fa-pen" />
                              </button>
                            )}
                            {mayModify(rec) && (
                              <button className="btn btn--danger btn--icon btn--sm" title="Delete"
                                      onClick={() => setConfirmTarget(rec)}>
                                <i className="fas fa-trash-alt" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Conference Presentation' : 'Add Conference Presentation'}
        size="lg"
        footer={<>
          <button className="btn btn--ghost" onClick={() => setModalOpen(false)}>Cancel</button>
          <button type="submit" form="presentation-form" className="btn btn--primary" disabled={saving}>
            {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : (editing ? 'Save Changes' : 'Create')}
          </button>
        </>}
      >
        <form id="presentation-form" onSubmit={handleSubmit}>
          {formError && <div className="alert alert--danger" style={{ marginBottom: 16 }}>{formError}</div>}

          <div className="form-group">
            <label className="form-label">Title of the Paper *</label>
            <input className="form-input" value={form.title} onChange={upd('title')} required />
          </div>

          <div className="form-group">
            <label className="form-label">Originating Research / Complete Paper</label>
            <select className="form-select" value={form.proposal_id} onChange={upd('proposal_id')}>
              <option value="">— None (Independent Presentation) —</option>
              {proposals.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
            <p className="form-hint" style={{ marginTop: 4, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Optional: Links this presentation to your complete paper / research lifecycle.
            </p>
          </div>

          <div className="form-row">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Type *</label>
              <select className="form-select" value={form.presentation_type} onChange={upd('presentation_type')}>
                <option value="">Select a type</option>
                {Object.entries(PRESENTATION_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Status *</label>
              <select className="form-select" value={form.conference_status} onChange={upd('conference_status')}>
                {Object.entries(CONFERENCE_STATUSES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Date of Presentation</label>
              <input type="date" className="form-input" value={form.event_date} onChange={upd('event_date')} />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Title of the Conference</label>
              <input className="form-input" value={form.venue_or_outlet} onChange={upd('venue_or_outlet')}
                     placeholder="e.g. 5th National R&D Conference" />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Organizer</label>
              <input className="form-input" value={form.organizer} onChange={upd('organizer')}
                     placeholder="e.g. DOST Region VIII" />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">URL</label>
            <input type="url" className="form-input" value={form.url} onChange={upd('url')}
                   placeholder="https://example.com" />
          </div>

          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea className="form-input" rows={3} value={form.description} onChange={upd('description')} />
          </div>

          <div style={{ marginTop: 'var(--space-5)' }}>
            <label className="form-label" style={{ fontWeight: 600 }}>Upload Documents</label>
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', margin: '0 0 var(--space-3)' }}>
              PDF only. Uploading over a slot replaces what is on file.
              {!editing && ' Files are attached once the record is created.'}
            </p>

            {/* Separate slots or one packet — the same documents either way. */}
            <div style={{ display: 'flex', gap: 'var(--space-4)', flexWrap: 'wrap', marginBottom: 'var(--space-3)' }}>
              {[
                ['separate', 'Separate files', 'Four PDFs, one per document'],
                ['combined', 'One combined PDF', 'A single PDF holding all four'],
              ].map(([mode, label, hint]) => (
                <label key={mode} style={{
                  display: 'flex', alignItems: 'flex-start', gap: 'var(--space-2)',
                  fontSize: 'var(--text-sm)', cursor: saving ? 'default' : 'pointer',
                }}>
                  <input type="radio" name="docMode" value={mode} checked={docMode === mode}
                         disabled={saving} onChange={() => selectDocMode(mode)} style={{ marginTop: 3 }} />
                  <span>
                    {label}
                    <span style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                      {hint}
                    </span>
                  </span>
                </label>
              ))}
            </div>

            {docMode === 'combined' ? (
              <div className="form-row" style={{ flexWrap: 'wrap' }}>
                <DocumentSlot
                  docKey={COMBINED_KEY}
                  existing={existingDocs[COMBINED_KEY]}
                  staged={files[COMBINED_KEY]}
                  onStage={stageFile}
                  onRemoveExisting={removeExisting}
                  disabled={saving}
                />
                <div style={{ flex: 2, minWidth: 220 }} />
              </div>
            ) : (
              <div className="form-row" style={{ flexWrap: 'wrap' }}>
                {DOC_KEYS.map(k => (
                  <DocumentSlot
                    key={k}
                    docKey={k}
                    existing={existingDocs[k]}
                    staged={files[k]}
                    onStage={stageFile}
                    onRemoveExisting={removeExisting}
                    disabled={saving}
                  />
                ))}
              </div>
            )}

            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', margin: 'var(--space-3) 0 0' }}>
              {docMode === 'combined'
                ? 'Up to 25 MB. Order the pages as abstract, acceptance, authority to travel, then certificate.'
                : 'Up to 10 MB each.'}
            </p>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
        onConfirm={handleDelete}
        title="Delete Presentation?"
        message={`"${confirmTarget?.title || ''}" and its uploaded documents will be removed.`}
        confirmText="Delete"
        loading={deleting}
        danger
      />
    </>
  );
}
