import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { policiesApi } from '../api/policiesApi';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import Modal from '../components/ui/Modal.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import FlashMessage from '../components/ui/FlashMessage.jsx';
import Pagination from '../components/ui/Pagination.jsx';
import { formatDate } from '../utils/helpers.js';
import { POLICY_TYPES, POLICY_STATUS_LABELS, POLICY_STATUS_COLORS } from '../utils/constants.js';
import EmptyState from '../components/ui/EmptyState.jsx';
import { reportRefreshError } from '../utils/backgroundRefresh.js';
import { useLiveRefresh } from '../hooks/useLiveRefresh.js';

const emptyForm = {
  title: '', policy_number: '', doc_type: 'policy', description: '',
  issuing_office: '', effective_date: '', review_date: '',
  status: 'draft', version: '', supersedes_id: '',
};

function StatusBadge({ status }) {
  const style = POLICY_STATUS_COLORS[status] || POLICY_STATUS_COLORS.draft;
  return (
    <span style={{
      background: style.bg, color: style.color,
      padding: '3px 10px', borderRadius: 999,
      fontSize: 'var(--text-xs)', fontWeight: 600, whiteSpace: 'nowrap',
    }}>
      {POLICY_STATUS_LABELS[status] || status}
    </span>
  );
}

export default function Policies() {
  const { user } = useAuth();
  const toast = useToast();
  const isManager = ['admin', 'coordinator'].includes(user?.role);
  const canDelete = user?.role === 'admin';

  const [policies, setPolicies] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [mode, setMode] = useState('create');
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [file, setFile] = useState(null);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [confirmTarget, setConfirmTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const toastRef = useRef(toast);
  toastRef.current = toast;
  const fetchPolicies = useCallback(({ silent = false, background = false } = {}) => {
    if (!silent && !background) setLoading(true);
    const params = { page, per_page: 20 };
    if (search) params.q = search;
    if (typeFilter) params.doc_type = typeFilter;
    if (statusFilter) params.status = statusFilter;

    policiesApi.list(params)
      .then(r => {
        setPolicies(r.data.data?.policies || []);
        setMeta(r.data.meta || null);
      })
      .catch(e => {
        // A live (silent) or after-save (background) refresh keeps the rows on
        // screen; only the after-save one reports the failure.
        if (background) reportRefreshError(toastRef.current, e);
        else if (!silent) setError(e.response?.data?.error || 'Failed to load policies.');
      })
      .finally(() => setLoading(false));
  }, [page, search, typeFilter, statusFilter]);

  useEffect(() => { fetchPolicies(); }, [fetchPolicies]);
  // Another account changed a policy or its verification.
  useLiveRefresh(['policy', 'verification'], () => fetchPolicies({ silent: true }));
  useEffect(() => { document.title = 'Policies | EVSU RMEIMS'; }, []);

  // Typing in the search box should land the user back on the first page —
  // page 3 of the old result set rarely exists in the new one.
  useEffect(() => { setPage(1); }, [search, typeFilter, statusFilter]);

  const upd = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const openCreate = () => {
    setMode('create');
    setEditingId(null);
    setForm(emptyForm);
    setFile(null);
    setFormError('');
    setModalOpen(true);
  };

  const [searchParams, setSearchParams] = useSearchParams();
  useEffect(() => {
    if (searchParams.get('new') === '1' || searchParams.get('create') === '1') {
      const propTitle = searchParams.get('title');
      openCreate();
      if (propTitle) {
        setForm(prev => ({
          ...prev,
          title: `Policy Recommendation: ${propTitle}`,
          description: `Derived from complete research: "${propTitle}".`,
        }));
      }
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('new');
      nextParams.delete('create');
      nextParams.delete('title');
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const openEdit = (p) => {
    setMode('edit');
    setEditingId(p.id);
    setForm({
      title: p.title,
      policy_number: p.policy_number || '',
      doc_type: p.doc_type,
      description: p.description || '',
      issuing_office: p.issuing_office || '',
      // <input type="date"> only accepts YYYY-MM-DD, so trim the time the API sends.
      effective_date: p.effective_date ? p.effective_date.slice(0, 10) : '',
      review_date: p.review_date ? p.review_date.slice(0, 10) : '',
      status: p.status,
      version: p.version || '',
      supersedes_id: p.supersedes_id || '',
    });
    setFile(null);
    setFormError('');
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.title.trim()) { setFormError('Title is required.'); return; }

    // Always multipart — the API reads the attachment off the same request.
    const body = new FormData();
    Object.entries(form).forEach(([k, v]) => { if (v !== '') body.append(k, v); });
    if (file) body.append('document', file);

    setSaving(true);
    try {
      if (mode === 'create') {
        await policiesApi.create(body);
        toast.success('Policy created.');
      } else {
        await policiesApi.update(editingId, body);
        toast.success('Policy updated.');
      }
      setModalOpen(false);
      fetchPolicies({ background: true });
    } catch (err) {
      setFormError(err.response?.data?.error || 'Failed to save policy.');
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await policiesApi.remove(confirmTarget.id);
      toast.success('Policy deleted.');
      setConfirmTarget(null);
      fetchPolicies({ background: true });
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to delete policy.');
    } finally { setDeleting(false); }
  };

  // Only a published issuance can be superseded, and never by itself.
  const supersedeOptions = policies.filter(p => p.status === 'active' && p.id !== editingId);

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Policies</h1>
          <p className="content__subtitle">
            {isManager
              ? 'Maintain the research office\'s policies, guidelines, and memoranda.'
              : 'Research policies, guidelines, and memoranda currently in effect.'}
          </p>
        </div>
        {isManager && (
          <div className="content__actions">
            <button className="btn btn--primary" onClick={openCreate}>
              <i className="fas fa-plus" /> New Policy
            </button>
          </div>
        )}
      </div>

      <FlashMessage type="danger" message={error} onClose={() => setError('')} />

      {/* ── Filters ── */}
      <div className="card" style={{ marginBottom: 'var(--space-4)' }}>
        <div className="form-row" style={{ marginBottom: 0 }}>
          <div className="form-group" style={{ flex: 2, marginBottom: 0 }}>
            <label className="form-label">Search</label>
            <input
              className="form-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Title, number, or description"
            />
          </div>
          <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
            <label className="form-label">Type</label>
            <select className="form-select" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="">All types</option>
              {Object.entries(POLICY_TYPES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </div>
          {isManager && (
            <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
              <label className="form-label">Status</label>
              <select className="form-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All statuses</option>
                {Object.entries(POLICY_STATUS_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
            </div>
          )}
        </div>
      </div>

      {/* ── Register ── */}
      {loading ? (
        <div className="card" style={{ padding: 'var(--space-8)', textAlign: 'center' }}>
          <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
        </div>
      ) : policies.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="fa-gavel"
            title="No policies yet"
            body={isManager
              ? 'Issue the first policy so faculty can see what governs their submissions.'
              : 'No policy has been issued yet.'}
            filtered={!!(search || typeFilter || statusFilter)}
            onClearFilters={() => { setSearch(''); setTypeFilter(''); setStatusFilter(''); }}
          />
        </div>
      ) : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table className="table" style={{ minWidth: 860 }}>
              <thead>
                <tr>
                  <th style={{ paddingLeft: 20, paddingRight: 8, width: 36 }}>#</th>
                  <th style={{ paddingLeft: 8 }}>Policy No.</th>
                  <th>Title</th>
                  <th>Type</th>
                  <th>Issuing Office</th>
                  <th>Effective Date</th>
                  <th>Version</th>
                  <th>Status</th>
                  {(isManager || canDelete) && <th style={{ width: 90 }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {policies.map((p, i) => (
                  <tr key={p.id}>
                    <td style={{ paddingLeft: 20, paddingRight: 8, color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}>
                      {i + 1}
                    </td>
                    <td style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {p.policy_number || '—'}
                    </td>
                    <td style={{ maxWidth: 340 }}>
                      <div>
                        <div>
                          <div style={{ fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.3 }}>{p.title}</div>
                          {p.supersedes_title && (
                            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
                              <i className="fas fa-rotate-left" style={{ marginRight: 3 }} />
                              Supersedes "{p.supersedes_title}"
                            </div>
                          )}
                          {p.description && (
                            <div style={{
                              fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 3,
                              maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                            }} title={p.description}>
                              {p.description}
                            </div>
                          )}
                        </div>
                      </div>
                    </td>
                    <td style={{ whiteSpace: 'nowrap', fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                      {POLICY_TYPES[p.doc_type] || p.doc_type}
                    </td>
                    <td style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', maxWidth: 200 }}>
                      {p.issuing_office || '—'}
                    </td>
                    <td style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {p.effective_date ? formatDate(p.effective_date) : '—'}
                    </td>
                    <td style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {p.version ? `v${p.version}` : '—'}
                    </td>
                    <td><StatusBadge status={p.status} /></td>
                    {(isManager || canDelete) && (
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          {p.file_path && (
                            <a href={`/${p.file_path}`} target="_blank" rel="noreferrer"
                               className="btn btn--ghost btn--icon btn--sm" title={p.file_name || 'Download'}>
                              <i className="fas fa-file-arrow-down" />
                            </a>
                          )}
                          {isManager && (
                            <button className="btn btn--warning btn--icon btn--sm" title="Edit" onClick={() => openEdit(p)}>
                              <i className="fas fa-pen" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              className="btn btn--danger btn--icon btn--sm"
                              title="Delete"
                              onClick={() => setConfirmTarget(p)}
                            >
                              <i className="fas fa-trash-alt" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Pagination meta={meta} onPageChange={setPage} />

      {/* ── Create / edit ── */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={mode === 'create' ? 'New Policy' : 'Edit Policy'}
        size="lg"
        footer={<>
          <button className="btn btn--ghost" onClick={() => setModalOpen(false)}>Cancel</button>
          <button type="submit" form="policy-form" className="btn btn--primary" disabled={saving}>
            {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : (mode === 'create' ? 'Create' : 'Save Changes')}
          </button>
        </>}
      >
        <form id="policy-form" onSubmit={handleSubmit}>
          <FlashMessage type="danger" message={formError} onClose={() => setFormError('')} />

          <div className="form-group">
            <label className="form-label">Title *</label>
            <input className="form-input" value={form.title} onChange={upd('title')} required
                   placeholder="e.g. Guidelines on Institutional Research Funding" />
          </div>

          <div className="form-row">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Policy Number</label>
              <input className="form-input" value={form.policy_number} onChange={upd('policy_number')} placeholder="e.g. RMO-2026-001" />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Type</label>
              <select className="form-select" value={form.doc_type} onChange={upd('doc_type')}>
                {Object.entries(POLICY_TYPES).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Version</label>
              <input className="form-input" value={form.version} onChange={upd('version')} placeholder="e.g. 1.0" />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea className="form-input" rows={3} value={form.description} onChange={upd('description')}
                      placeholder="What this issuance covers" />
          </div>

          <div className="form-row">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Issuing Office</label>
              <input className="form-input" value={form.issuing_office} onChange={upd('issuing_office')}
                     placeholder="e.g. Research and Extension Office" />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Effective Date</label>
              <input type="date" className="form-input" value={form.effective_date} onChange={upd('effective_date')} />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Next Review</label>
              <input type="date" className="form-input" value={form.review_date} onChange={upd('review_date')} />
            </div>
          </div>

          <div className="form-row">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Status</label>
              <select className="form-select" value={form.status} onChange={upd('status')}>
                {Object.entries(POLICY_STATUS_LABELS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}
              </select>
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                Setting this to “In Effect” notifies everyone.
              </span>
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Supersedes</label>
              <select className="form-select" value={form.supersedes_id} onChange={upd('supersedes_id')}>
                <option value="">— None —</option>
                {supersedeOptions.map(p => (
                  <option key={p.id} value={p.id}>{p.policy_number ? `${p.policy_number} — ` : ''}{p.title}</option>
                ))}
              </select>
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                The selected issuance is retired when this one takes effect.
              </span>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Document (PDF or Word, max 10 MB)</label>
            <input
              type="file"
              className="form-input"
              accept=".pdf,.doc,.docx"
              onChange={(e) => setFile(e.target.files?.[0] || null)}
            />
            {mode === 'edit' && (
              <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                Leave empty to keep the current attachment.
              </span>
            )}
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
        onConfirm={handleDelete}
        title="Delete Policy?"
        message={`"${confirmTarget?.title || ''}" will be removed from the register. Anything that superseded it keeps its reference.`}
        confirmText="Delete"
        loading={deleting}
        danger
      />
    </div>
  );
}
