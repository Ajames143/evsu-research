import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import api from '../../api/axios.js';
import FlashMessage from '../../components/ui/FlashMessage.jsx';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import { PUBLICATION_INDEX_TYPES, PUBLICATION_INDEX_COLORS } from '../../utils/constants.js';
import { rowNumber } from '../../utils/helpers.js';

const emptyForm = {
  title: '',
  index_type: 'non_indexed',
  status: 'ongoing',
  publication_year: new Date().getFullYear(),
  url: '',
};

function displayName(u) {
  if (u.first_name || u.last_name)
    return [u.first_name, u.last_name].filter(Boolean).join(' ');
  return u.email?.split('@')[0] || 'User';
}

function fmtDate(ds) {
  if (!ds) return '—';
  return new Date(ds).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
}

function IndexBadge({ indexType }) {
  const label = PUBLICATION_INDEX_TYPES[indexType] || indexType;
  const color = PUBLICATION_INDEX_COLORS[indexType] || '#6B7280';
  return (
    <span style={{
      background: color, color: '#fff',
      padding: '3px 10px', borderRadius: 999,
      fontSize: '0.75rem', fontWeight: 600, whiteSpace: 'nowrap',
    }}>{label}</span>
  );
}

function StatusBadge({ status }) {
  const style = status === 'completed'
    ? { bg: '#D1FAE5', color: '#065F46' }
    : { bg: '#DBEAFE', color: '#1D4ED8' };
  return (
    <span style={{
      background: style.bg, color: style.color,
      padding: '3px 10px', borderRadius: 999,
      fontSize: '0.75rem', fontWeight: 600, whiteSpace: 'nowrap',
    }}>{status === 'completed' ? 'Completed' : 'Ongoing'}</span>
  );
}

export default function PublicationList() {
  const { user } = useAuth();
  const isFaculty = user?.role === 'faculty';
  const isReviewer = ['admin', 'coordinator'].includes(user?.role);
  const canCreate = isFaculty;

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [form, setForm] = useState(emptyForm);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('create');
  const [selectedPub, setSelectedPub] = useState(null);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  const [confirm, setConfirm] = useState(null);
  const [actionError, setActionError] = useState('');

  const [debSearch, setDebSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebSearch(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  const fetchPublications = useCallback(() => {
    setLoading(true);
    setError('');
    const q = new URLSearchParams({ page, per_page: 20 });
    if (debSearch) q.set('search', debSearch);
    if (status) q.set('status', status);

    api.get(`/publications?${q}`)
      .then(r => setData(r.data))
      .catch(e => setError(e.response?.data?.error || 'Failed to load publications.'))
      .finally(() => setLoading(false));
  }, [page, debSearch, status]);

  useEffect(() => { fetchPublications(); }, [fetchPublications]);
  useEffect(() => { document.title = 'Publications | EVSU RMEIMS'; }, []);

  const pubs = data?.data || [];
  const meta = data?.meta || {};

  const resetForm = () => {
    setForm(emptyForm);
    setFormError('');
    setFormSuccess('');
    setSelectedPub(null);
  };

  const openCreateModal = () => {
    resetForm();
    setModalMode('create');
    setModalOpen(true);
  };

  const openEditModal = (p) => {
    setSelectedPub(p);
    setForm({
      title: p.title || '',
      index_type: p.index_type || 'non_indexed',
      status: p.status || 'ongoing',
      publication_year: p.publication_year || new Date().getFullYear(),
      url: p.url || '',
    });
    setFormError('');
    setFormSuccess('');
    setModalMode('edit');
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    resetForm();
  };

  const handleFormChange = (key) => (e) => {
    setForm(f => ({ ...f, [key]: e.target.value }));
  };

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');
    setSaving(true);
    try {
      if (!form.title.trim())
        throw new Error('Title is required.');
      if (!form.publication_year || form.publication_year < 1900 || form.publication_year > new Date().getFullYear())
        throw new Error('Publication year must be between 1900 and current year.');

      const payload = {
        title: form.title.trim(),
        index_type: form.index_type,
        status: form.status,
        publication_year: form.publication_year ? parseInt(form.publication_year) : null,
        url: form.url.trim() || undefined,
      };

      if (modalMode === 'create') {
        await api.post('/publications', payload);
        setFormSuccess('Publication created successfully.');
      } else if (selectedPub) {
        await api.patch(`/publications/${selectedPub.id}`, payload);
        setFormSuccess('Publication updated successfully.');
      }
      fetchPublications();
      setTimeout(closeModal, 700);
    } catch (err) {
      setFormError(err.response?.data?.error || err.message || 'Failed to save publication.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (p) => {
    setActionError('');
    setConfirm({
      message: `Delete "${p.title}"?`,
      danger: true,
      onConfirm: async () => {
        setConfirm(null);
        try {
          await api.delete(`/publications/${p.id}`);
          fetchPublications();
        } catch (e) {
          setActionError(e.response?.data?.error || 'Failed to delete publication.');
        }
      },
    });
  };

  return (
    <div style={{ padding: '32px' }}>
      {/* Header */}
      <div className="content__header">
        <div>
          <h1 className="content__title">Publications</h1>
          <p className="content__subtitle">Track your research publications across verified indexes.</p>
        </div>
        {canCreate && (
          <button className="btn btn--primary" onClick={openCreateModal}>
            <i className="fas fa-plus" /> Add Publication
          </button>
        )}
      </div>

      {error && <div className="alert alert--danger" style={{ marginBottom: 20 }}>{error}</div>}

      {/* Search + Filter */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, alignItems: 'center' }}>
        {/* Search */}
        <div style={{ flex: 1, position: 'relative' }}>
          <i className="fas fa-search" style={{
            position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)',
            color: '#9CA3AF', fontSize: '0.85rem', pointerEvents: 'none',
          }} />
          <input
            type="text"
            className="form-input"
            placeholder="Search publications..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
            style={{ paddingLeft: 38 }}
          />
        </div>

        {/* Status filter */}
        <div style={{ position: 'relative' }}>
          <select
            className="form-input"
            value={status}
            onChange={e => { setStatus(e.target.value); setPage(1); }}
            style={{ appearance: 'none', paddingRight: 32, minWidth: 120 }}
          >
            <option value="">All Status</option>
            <option value="ongoing">Ongoing</option>
            <option value="completed">Completed</option>
          </select>
          <i className="fas fa-chevron-down" style={{
            position: 'absolute', right: 11, top: '50%', transform: 'translateY(-50%)',
            color: '#9CA3AF', fontSize: '0.7rem', pointerEvents: 'none',
          }} />
        </div>
      </div>

      {/* Note about verification */}
      <div style={{
        background: '#EFF6FF', border: '1px solid #DBEAFE', borderRadius: 8,
        padding: 12, marginBottom: 20, color: '#1E40AF', fontSize: '0.875rem',
      }}>
        <i className="fas fa-info-circle" /> Publications are verified against Web of Science, Scopus, ASEAN Citation Index (ACI), or listed as non-indexed.
      </div>

      {/* Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table className="table" style={{ minWidth: 900 }}>
            <thead>
              <tr>
                <th className="table__rownum" style={{ paddingLeft: 24, paddingRight: 16 }}>#</th>
                {['Title', 'Index Type', 'Year', 'Status', isFaculty ? 'Author' : isReviewer ? 'Faculty' : '', 'Created', canCreate || isReviewer ? 'Actions' : ''].filter(Boolean).map(h => (
                  <th key={h} style={{ paddingLeft: 16, paddingRight: 16 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={isFaculty ? 7 : isReviewer ? 8 : 7} style={{ padding: 40, textAlign: 'center' }}>
                    <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
                  </td>
                </tr>
              ) : pubs.length === 0 ? (
                <tr>
                  <td colSpan={isFaculty ? 7 : isReviewer ? 8 : 7} style={{ padding: 48, textAlign: 'center', color: '#9CA3AF' }}>
                    <i className="fas fa-book" style={{ fontSize: '2rem', display: 'block', marginBottom: 8, opacity: 0.3 }} />
                    No publications found
                  </td>
                </tr>
              ) : pubs.map((p, i) => (
                <tr key={p.id}>
                  {/* Sequential display number — not the database id */}
                  <td className="table__rownum" style={{ paddingLeft: 24, paddingRight: 16 }}>{rowNumber(i, meta)}</td>
                  <td style={{ paddingLeft: 16, paddingRight: 16, maxWidth: 300 }}>
                    <a href={p.url} target="_blank" rel="noopener noreferrer" style={{ color: '#0891B2', textDecoration: 'none' }}>
                      {p.title}
                    </a>
                  </td>
                  <td><IndexBadge indexType={p.index_type} /></td>
                  <td style={{ color: '#6B7280', fontSize: '0.875rem' }}>{p.publication_year || '—'}</td>
                  <td><StatusBadge status={p.status} /></td>
                  {isReviewer && (
                    <td style={{ color: '#6B7280', fontSize: '0.875rem' }}>
                      {displayName(p)}
                    </td>
                  )}
                  <td style={{ color: '#6B7280', fontSize: '0.875rem', whiteSpace: 'nowrap' }}>
                    {fmtDate(p.created_at)}
                  </td>
                  {(canCreate || isReviewer) && (
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        {(isFaculty || isReviewer) && (
                          <button
                            className="btn btn--ghost btn--icon btn--sm"
                            title="Edit"
                            style={{ border: 'none', color: '#374151' }}
                            onClick={() => openEditModal(p)}
                          >
                            <i className="fas fa-pencil" />
                          </button>
                        )}
                        {(isFaculty || isReviewer) && (
                          <button
                            onClick={() => handleDelete(p)}
                            title="Delete"
                            style={{
                              width: 28, height: 28, borderRadius: 6,
                              border: '1px solid #FCA5A5', background: 'transparent',
                              color: '#EF4444', cursor: 'pointer',
                              display: 'flex', alignItems: 'center', justifyContent: 'center',
                              fontSize: '0.8rem', transition: 'all 0.15s',
                            }}
                            onMouseEnter={e => { e.currentTarget.style.background = '#FEE2E2'; }}
                            onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; }}
                          >
                            <i className="fas fa-trash" />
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

        {/* Pagination */}
        {!loading && meta.last_page > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '14px 24px', borderTop: '1px solid #F3F4F6' }}>
            <span style={{ fontSize: '0.8125rem', color: '#6B7280' }}>
              Showing {((meta.page - 1) * meta.per_page) + 1}–{Math.min(meta.page * meta.per_page, meta.total)} of {meta.total}
            </span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button className="btn btn--ghost btn--sm" disabled={meta.page <= 1} onClick={() => setPage(p => p - 1)}>
                <i className="fas fa-chevron-left" />
              </button>
              {Array.from({ length: meta.last_page }, (_, i) => i + 1)
                .filter(n => n === 1 || n === meta.last_page || Math.abs(n - meta.page) <= 1)
                .reduce((acc, n, i, arr) => { if (i > 0 && n - arr[i - 1] > 1) acc.push('…'); acc.push(n); return acc; }, [])
                .map((n, i) =>
                  n === '…'
                    ? <span key={`e${i}`} style={{ padding: '4px 6px', color: '#9CA3AF' }}>…</span>
                    : <button key={n} className={`btn btn--sm ${n === meta.page ? 'btn--primary' : 'btn--ghost'}`} onClick={() => setPage(n)}>{n}</button>
                )}
              <button className="btn btn--ghost btn--sm" disabled={meta.page >= meta.last_page} onClick={() => setPage(p => p + 1)}>
                <i className="fas fa-chevron-right" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modal */}
      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={modalMode === 'create' ? 'Add Publication' : 'Edit Publication'}
        size="md"
        footer={(
          <>
            <button type="button" className="btn btn--ghost" onClick={closeModal}>Cancel</button>
            <button type="submit" form="pub-form" className="btn btn--primary" disabled={saving}>
              {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : (modalMode === 'create' ? 'Create' : 'Save')}
            </button>
          </>
        )}
      >
        <form id="pub-form" onSubmit={handleSubmitForm}>
          <FlashMessage type="danger" message={formError} onClose={() => setFormError('')} />
          <FlashMessage type="success" message={formSuccess} onClose={() => setFormSuccess('')} />

          <div className="form-group">
            <label className="form-label">Title *</label>
            <input
              type="text"
              className="form-input"
              value={form.title}
              onChange={handleFormChange('title')}
              required
              placeholder="Publication title"
            />
          </div>

          <div className="form-row">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Index Type *</label>
              <select
                className="form-input"
                value={form.index_type}
                onChange={handleFormChange('index_type')}
              >
                {Object.entries(PUBLICATION_INDEX_TYPES).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Status *</label>
              <select
                className="form-input"
                value={form.status}
                onChange={handleFormChange('status')}
              >
                <option value="ongoing">Ongoing</option>
                <option value="completed">Completed</option>
              </select>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Publication Year</label>
            <input
              type="number"
              className="form-input"
              value={form.publication_year}
              onChange={handleFormChange('publication_year')}
              min="1900"
              max={new Date().getFullYear()}
            />
          </div>

          <div className="form-group">
            <label className="form-label">URL</label>
            <input
              type="url"
              className="form-input"
              value={form.url}
              onChange={handleFormChange('url')}
              placeholder="https://example.com/publication"
            />
          </div>
        </form>
      </Modal>

      {/* Confirm Dialog */}
      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm?.onConfirm()}
        message={confirm?.message || ''}
        danger={!!confirm?.danger}
        confirmText="Delete"
      />

      {/* Action error */}
      {actionError && (
        <div style={{
          position: 'fixed', bottom: 24, right: 24, zIndex: 1300,
          background: '#FEE2E2', color: '#B91C1C',
          border: '1px solid #FCA5A5',
          borderRadius: 10, padding: '12px 18px',
          display: 'flex', alignItems: 'center', gap: 10,
          boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
          fontSize: '0.875rem', fontWeight: 500, maxWidth: 360,
        }}>
          <i className="fas fa-exclamation-circle" />
          <span style={{ flex: 1 }}>{actionError}</span>
          <button
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#B91C1C', padding: 2 }}
            onClick={() => setActionError('')}
          >
            <i className="fas fa-times" />
          </button>
        </div>
      )}
    </div>
  );
}
