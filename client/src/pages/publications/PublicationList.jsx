import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import api from '../../api/axios.js';
import FlashMessage from '../../components/ui/FlashMessage.jsx';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import { PUBLICATION_INDEX_TYPES, PUBLICATION_INDEX_COLORS, parseIndexTypes } from '../../utils/constants.js';
import { rowNumber } from '../../utils/helpers.js';

const emptyForm = {
  title: '',
  // A list: a paper indexed in both Scopus and Web of Science says so.
  index_types: ['non_indexed'],
  status: 'ongoing',
  publication_year: new Date().getFullYear(),
  url: '',
  co_authors: '',
};

const DISSEMINATION_TYPES = {
  conference_presentation: 'Conference Presentation',
  patent: 'Patent / IP',
  citation: 'Citation',
  media_coverage: 'Media Coverage',
};

const emptyDisseminationForm = {
  type: 'conference_presentation',
  title: '',
  venue_or_outlet: '',
  event_date: '',
  url: '',
  description: '',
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

/* One badge per index the paper sits in — a combination shows both. */
function IndexBadge({ indexType }) {
  const types = parseIndexTypes(indexType);
  if (types.length === 0) return <span style={{ color: '#9CA3AF' }}>—</span>;
  return (
    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
      {types.map(t => (
        <span key={t} style={{
          background: PUBLICATION_INDEX_COLORS[t] || '#6B7280', color: '#fff',
          padding: '3px 10px', borderRadius: 999,
          fontSize: '0.75rem', fontWeight: 600, whiteSpace: 'nowrap',
        }}>{PUBLICATION_INDEX_TYPES[t] || t}</span>
      ))}
    </div>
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

  const [tab, setTab] = useState('publications');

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
      index_types: parseIndexTypes(p.index_type).length
        ? parseIndexTypes(p.index_type)
        : ['non_indexed'],
      status: p.status || 'ongoing',
      publication_year: p.publication_year || new Date().getFullYear(),
      url: p.url || '',
      co_authors: p.co_authors || '',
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

  // Index types are a combination, with one exclusion: "Non-indexed" cannot
  // be true alongside a real index, so picking either side clears the other.
  // Clearing the last index falls back to Non-indexed rather than nothing.
  const toggleIndexType = (key) => {
    setForm(f => {
      const has = f.index_types.includes(key);
      if (key === 'non_indexed') return { ...f, index_types: ['non_indexed'] };
      const next = (has ? f.index_types.filter(t => t !== key) : [...f.index_types, key])
        .filter(t => t !== 'non_indexed');
      return { ...f, index_types: next.length ? next : ['non_indexed'] };
    });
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
        index_type: form.index_types,
        status: form.status,
        publication_year: form.publication_year ? parseInt(form.publication_year) : null,
        url: form.url.trim() || undefined,
        co_authors: form.co_authors.trim() || undefined,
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
          <p className="content__subtitle">Track your research publications and dissemination activities.</p>
        </div>
        {tab === 'publications' && canCreate && (
          <button className="btn btn--primary" onClick={openCreateModal}>
            <i className="fas fa-plus" /> Add Publication
          </button>
        )}
      </div>

      <div className="tabs">
        <button className={`tabs__item${tab === 'publications' ? ' active' : ''}`} onClick={() => setTab('publications')}>
          Publications
        </button>
        <button className={`tabs__item${tab === 'dissemination' ? ' active' : ''}`} onClick={() => setTab('dissemination')}>
          Dissemination
        </button>
      </div>

      {tab === 'dissemination' ? (
        <DisseminationSection user={user} />
      ) : (
        <>

          {error && <div className="alert alert--danger" style={{ marginBottom: 20 }}>{error}</div>}

          {/* Search + Filter */}
          <div className="cluster" style={{ gap: 12, marginBottom: 20 }}>
            {/* Search */}
            <div className="cluster__grow" style={{ flexBasis: '16rem', position: 'relative' }}>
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
            <div className="cluster__grow" style={{ flexBasis: '9rem', maxWidth: '14rem', position: 'relative' }}>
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
                    {['Title', isFaculty ? 'Co-Author' : '', 'Index Type', 'Year', 'Status', isReviewer ? 'Faculty' : '', 'Created', canCreate || isReviewer ? 'Actions' : ''].filter(Boolean).map(h => (
                      <th key={h} style={{ paddingLeft: 16, paddingRight: 16 }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={isFaculty ? 8 : isReviewer ? 8 : 6} style={{ padding: 40, textAlign: 'center' }}>
                        <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
                      </td>
                    </tr>
                  ) : pubs.length === 0 ? (
                    <tr>
                      <td colSpan={isFaculty ? 8 : isReviewer ? 8 : 6} style={{ padding: 48, textAlign: 'center', color: '#9CA3AF' }}>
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
                      {isFaculty && (
                        <td style={{ color: '#6B7280', fontSize: '0.875rem' }}>
                          {p.co_authors || '—'}
                        </td>
                      )}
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

              <div className="form-group">
                <label className="form-label">Co-Author(s)</label>
                <input
                  type="text"
                  className="form-input"
                  value={form.co_authors}
                  onChange={handleFormChange('co_authors')}
                  placeholder="e.g. Jane Dela Cruz, Mark Santos"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Index Type *</label>
                <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', padding: '4px 0' }}>
                  {Object.entries(PUBLICATION_INDEX_TYPES).map(([k, v]) => (
                    <label key={k} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.875rem', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={form.index_types.includes(k)}
                        onChange={() => toggleIndexType(k)}
                      />
                      {v}
                    </label>
                  ))}
                </div>

              </div>

              <div className="form-row">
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
                <div className="form-group" style={{ flex: 1 }}>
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
        </>
      )}
    </div>
  );
}

function DisseminationSection({ user }) {
  const isFaculty = user?.role === 'faculty';
  const isReviewer = ['admin', 'coordinator'].includes(user?.role);
  const canCreate = isFaculty;

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [form, setForm] = useState(emptyDisseminationForm);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('create');
  const [selected, setSelected] = useState(null);
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [saving, setSaving] = useState(false);

  const [confirm, setConfirm] = useState(null);
  const [actionError, setActionError] = useState('');

  const fetchRecords = useCallback(() => {
    setLoading(true);
    setError('');
    api.get('/dissemination?per_page=100')
      .then(r => setData(r.data))
      .catch(e => setError(e.response?.data?.error || 'Failed to load dissemination records.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { fetchRecords(); }, [fetchRecords]);

  const records = data?.data || [];

  const resetForm = () => {
    setForm(emptyDisseminationForm);
    setFormError('');
    setFormSuccess('');
    setSelected(null);
  };

  const openCreateModal = () => {
    resetForm();
    setModalMode('create');
    setModalOpen(true);
  };

  const openEditModal = (r) => {
    setSelected(r);
    setForm({
      type: r.type || 'conference_presentation',
      title: r.title || '',
      venue_or_outlet: r.venue_or_outlet || '',
      event_date: r.event_date ? r.event_date.slice(0, 10) : '',
      url: r.url || '',
      description: r.description || '',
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

  const handleFormChange = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }));

  const handleSubmitForm = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');
    setSaving(true);
    try {
      if (!form.title.trim()) throw new Error('Title is required.');

      const payload = { ...form, title: form.title.trim() };

      if (modalMode === 'create') {
        await api.post('/dissemination', payload);
        setFormSuccess('Dissemination record created successfully.');
      } else if (selected) {
        await api.patch(`/dissemination/${selected.id}`, payload);
        setFormSuccess('Dissemination record updated successfully.');
      }
      fetchRecords();
      setTimeout(closeModal, 700);
    } catch (err) {
      setFormError(err.response?.data?.error || err.message || 'Failed to save dissemination record.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (r) => {
    setActionError('');
    setConfirm({
      message: `Delete "${r.title}"?`,
      danger: true,
      onConfirm: async () => {
        setConfirm(null);
        try {
          await api.delete(`/dissemination/${r.id}`);
          fetchRecords();
        } catch (e) {
          setActionError(e.response?.data?.error || 'Failed to delete dissemination record.');
        }
      },
    });
  };

  return (
    <>
      {canCreate && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 16 }}>
          <button className="btn btn--primary" onClick={openCreateModal}>
            <i className="fas fa-plus" /> Add Record
          </button>
        </div>
      )}

      {error && <div className="alert alert--danger" style={{ marginBottom: 20 }}>{error}</div>}

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table className="table" style={{ minWidth: 900 }}>
            <thead>
              <tr>
                <th className="table__rownum" style={{ paddingLeft: 24, paddingRight: 16 }}>#</th>
                {['Title', 'Type', 'Venue / Outlet', 'Date', isReviewer ? 'Faculty' : '', canCreate || isReviewer ? 'Actions' : ''].filter(Boolean).map(h => (
                  <th key={h} style={{ paddingLeft: 16, paddingRight: 16 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={{ padding: 40, textAlign: 'center' }}>
                    <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: 48, textAlign: 'center', color: '#9CA3AF' }}>
                    <i className="fas fa-bullhorn" style={{ fontSize: '2rem', display: 'block', marginBottom: 8, opacity: 0.3 }} />
                    No dissemination records found
                  </td>
                </tr>
              ) : records.map((r, i) => (
                <tr key={r.id}>
                  <td className="table__rownum" style={{ paddingLeft: 24, paddingRight: 16 }}>{i + 1}</td>
                  <td style={{ paddingLeft: 16, paddingRight: 16, maxWidth: 300 }}>
                    {r.url ? (
                      <a href={r.url} target="_blank" rel="noopener noreferrer" style={{ color: '#0891B2', textDecoration: 'none' }}>{r.title}</a>
                    ) : r.title}
                  </td>
                  <td style={{ color: '#6B7280', fontSize: '0.875rem' }}>{DISSEMINATION_TYPES[r.type] || r.type}</td>
                  <td style={{ color: '#6B7280', fontSize: '0.875rem' }}>{r.venue_or_outlet || '—'}</td>
                  <td style={{ color: '#6B7280', fontSize: '0.875rem', whiteSpace: 'nowrap' }}>{fmtDate(r.event_date)}</td>
                  {isReviewer && (
                    <td style={{ color: '#6B7280', fontSize: '0.875rem' }}>{displayName(r)}</td>
                  )}
                  {(canCreate || isReviewer) && (
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <button className="btn btn--ghost btn--icon btn--sm" title="Edit" style={{ border: 'none', color: '#374151' }} onClick={() => openEditModal(r)}>
                          <i className="fas fa-pencil" />
                        </button>
                        <button
                          onClick={() => handleDelete(r)}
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
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={closeModal}
        title={modalMode === 'create' ? 'Add Dissemination Record' : 'Edit Dissemination Record'}
        size="md"
        footer={(
          <>
            <button type="button" className="btn btn--ghost" onClick={closeModal}>Cancel</button>
            <button type="submit" form="dissemination-form" className="btn btn--primary" disabled={saving}>
              {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : (modalMode === 'create' ? 'Create' : 'Save')}
            </button>
          </>
        )}
      >
        <form id="dissemination-form" onSubmit={handleSubmitForm}>
          <FlashMessage type="danger" message={formError} onClose={() => setFormError('')} />
          <FlashMessage type="success" message={formSuccess} onClose={() => setFormSuccess('')} />

          <div className="form-group">
            <label className="form-label">Type *</label>
            <select className="form-input" value={form.type} onChange={handleFormChange('type')}>
              {Object.entries(DISSEMINATION_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Title *</label>
            <input type="text" className="form-input" value={form.title} onChange={handleFormChange('title')} required placeholder="Title" />
          </div>

          <div className="form-row">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Venue / Outlet</label>
              <input type="text" className="form-input" value={form.venue_or_outlet} onChange={handleFormChange('venue_or_outlet')} placeholder="e.g. 5th National R&D Conference" />
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Date</label>
              <input type="date" className="form-input" value={form.event_date} onChange={handleFormChange('event_date')} />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">URL</label>
            <input type="url" className="form-input" value={form.url} onChange={handleFormChange('url')} placeholder="https://example.com" />
          </div>

          <div className="form-group">
            <label className="form-label">Description</label>
            <textarea className="form-input form-textarea" rows={3} value={form.description} onChange={handleFormChange('description')} />
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!confirm}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm?.onConfirm()}
        message={confirm?.message || ''}
        danger={!!confirm?.danger}
        confirmText="Delete"
      />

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
    </>
  );
}
