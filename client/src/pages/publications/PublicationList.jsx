import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import api from '../../api/axios.js';
import FlashMessage from '../../components/ui/FlashMessage.jsx';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import CommercializationSection from '../../components/publications/CommercializationSection.jsx';
import PresentationsSection from '../../components/publications/PresentationsSection.jsx';
import { PUBLICATION_TYPES, PUBLICATION_INDEX_TYPES, PUBLICATION_INDEX_COLORS, parseIndexTypes } from '../../utils/constants.js';
import { rowNumber } from '../../utils/helpers.js';

const emptyForm = {
  title: '',
  publication_type: 'journal_article',
  // Journal Article only
  journal_name: '',
  volume_no: '',
  issue_no: '',
  // Edited Book Chapter and Book
  publisher: '',
  // Book only
  isbn: '',
  // A list: a paper indexed in both Scopus and Web of Science says so.
  index_types: ['non_indexed'],
  status: 'ongoing',
  publication_year: new Date().getFullYear(),
  url: '',
  // Co-authors who hold a faculty account, as [{ id, name }] — see
  // CoAuthorPicker. Co-authors from outside the institution have no account
  // to link to, so they are kept as a list of plain names and flattened to
  // the API's comma-separated `co_authors` string on save.
  co_author_links: [],
  external_co_authors: [],
};

/** Which extra fields each publication type asks for. Mirrors TYPE_FIELDS in server/routes/publications.js. */
const TYPE_FIELDS = {
  journal_article: ['journal_name', 'volume_no', 'issue_no'],
  book_chapter: ['publisher'],
  book: ['publisher', 'isbn'],
};

/**
 * Conference presentations moved to their own tab (PresentationsSection) once
 * they grew fields and documents of their own, so the generic dissemination
 * form no longer offers the type and the list filters it out.
 */
const DISSEMINATION_TYPES = {
  patent: 'Patent / IP',
  citation: 'Citation',
  media_coverage: 'Media Coverage',
};

const emptyDisseminationForm = {
  type: 'patent',
  title: '',
  venue_or_outlet: '',
  event_date: '',
  url: '',
  description: '',
};

/**
 * The API returns the linked co-authors as two parallel comma-separated
 * lists, both ordered by name, so they zip back into [{ id, name }].
 */
function parseCoAuthorLinks(p) {
  const ids = String(p.co_author_ids || '').split(',').map(s => s.trim()).filter(Boolean);
  const names = String(p.co_author_names || '').split(',').map(s => s.trim()).filter(Boolean);
  return ids.map((id, i) => ({ id: Number(id), name: names[i] || `Faculty #${id}` }));
}

/**
 * Co-authors from outside the institution are stored as one comma-separated
 * string (there is no record to link them to); the form edits them as a list.
 */
function parseExternalCoAuthors(value) {
  return String(value || '').split(',').map(s => s.trim()).filter(Boolean);
}

/**
 * The one-line citation detail under a title: journal, volume and issue for
 * an article; publisher (and ISBN for a book) otherwise. Blank when none of
 * the type's fields were filled in.
 */
function sourceLine(p) {
  if (p.publication_type === 'journal_article') {
    const vol = [p.volume_no && `Vol. ${p.volume_no}`, p.issue_no && `No. ${p.issue_no}`].filter(Boolean).join(', ');
    return [p.journal_name, vol].filter(Boolean).join(' · ');
  }
  return [p.publisher, p.isbn && `ISBN ${p.isbn}`].filter(Boolean).join(' · ');
}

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

function TypeBadge({ type }) {
  const label = PUBLICATION_TYPES[type] || PUBLICATION_TYPES.journal_article;
  return (
    <span style={{
      background: '#F3F4F6', color: '#374151',
      padding: '3px 10px', borderRadius: 999,
      fontSize: '0.75rem', fontWeight: 600, whiteSpace: 'nowrap',
    }}>{label}</span>
  );
}

/**
 * Co-authors who hold a faculty account are picked from the roster instead of
 * typed, so the publication is linked to their record and shows up in their
 * own list. The free-text field beside it stays for co-authors from outside
 * the institution, who have no account to link to.
 *
 * Holds [{ id, name }] rather than bare ids so an already-saved co-author
 * still renders before the roster search that would name them has run.
 */
/**
 * One removable co-author. `tone` separates the two lists at a glance:
 * teal for a linked faculty account, slate for someone from outside.
 */
function CoAuthorChip({ label, onRemove, tone = 'faculty' }) {
  const c = tone === 'faculty'
    ? { bg: '#ECFEFF', fg: '#0E7490', border: '#A5F3FC' }
    : { bg: '#F8FAFC', fg: '#334155', border: '#CBD5E1' };
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      background: c.bg, color: c.fg, border: `1px solid ${c.border}`,
      borderRadius: 999, padding: '3px 6px 3px 10px', fontSize: '0.8125rem', fontWeight: 500,
    }}>
      {label}
      <button
        type="button"
        onClick={onRemove}
        title={`Remove ${label}`}
        style={{
          border: 'none', background: 'none', cursor: 'pointer',
          color: c.fg, padding: 0, lineHeight: 1, fontSize: '0.75rem',
        }}
      >
        <i className="fas fa-times" />
      </button>
    </span>
  );
}

function CoAuthorPicker({ value, onChange, excludeId }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [open, setOpen] = useState(false);

  // The field behaves like a dropdown: focusing it lists faculty right away,
  // so a co-author can be picked without knowing what to type, and typing
  // narrows the same list instead of being what reveals it.
  useEffect(() => {
    if (!open) return;
    const q = query.trim();
    setSearching(true);
    const t = setTimeout(() => {
      api.get('/faculty', { params: { ...(q ? { search: q } : {}), per_page: 50 } })
        .then(r => setResults(r.data?.data || []))
        .catch(() => setResults([]))
        .finally(() => setSearching(false));
    }, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [query, open]);

  const add = (f) => {
    if (!value.some(v => v.id === f.id))
      onChange([...value, { id: f.id, name: displayName(f) }]);
    setQuery('');
    setResults([]);
    setOpen(false);
  };

  const remove = (id) => onChange(value.filter(v => v.id !== id));

  const matches = results.filter(f => f.id !== excludeId && !value.some(v => v.id === f.id));

  return (
    <div>
      {value.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
          {value.map(v => (
            <CoAuthorChip key={v.id} label={v.name} onRemove={() => remove(v.id)} />
          ))}
        </div>
      )}

      <div style={{ position: 'relative' }}>
        <input
          type="text"
          className="form-input"
          value={query}
          placeholder="Select or search faculty by name, email or department…"
          style={{ paddingRight: 32 }}
          onChange={e => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
        />
        <i
          className="fas fa-chevron-down"
          onMouseDown={e => { e.preventDefault(); setOpen(o => !o); }}
          style={{
            position: 'absolute', right: 11, top: '50%', transform: 'translateY(-50%)',
            color: '#9CA3AF', fontSize: '0.7rem', cursor: 'pointer',
          }}
        />
        {open && (
          <div style={{
            position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 20,
            marginTop: 4, background: '#fff', border: '1px solid #E5E7EB',
            borderRadius: 8, boxShadow: '0 6px 20px rgba(0,0,0,0.10)',
            maxHeight: 220, overflowY: 'auto',
          }}>
            {searching ? (
              <div style={{ padding: 12, color: '#9CA3AF', fontSize: '0.8125rem' }}>Searching…</div>
            ) : matches.length === 0 ? (
              <div style={{ padding: 12, color: '#9CA3AF', fontSize: '0.8125rem' }}>
                {query.trim() ? 'No matching faculty' : 'No faculty available'}
              </div>
            ) : matches.map(f => (
              <button
                key={f.id}
                type="button"
                onMouseDown={e => e.preventDefault()}
                onClick={() => add(f)}
                style={{
                  display: 'block', width: '100%', textAlign: 'left',
                  padding: '8px 12px', border: 'none', background: 'none',
                  cursor: 'pointer', fontSize: '0.875rem',
                }}
                onMouseEnter={e => { e.currentTarget.style.background = '#F9FAFB'; }}
                onMouseLeave={e => { e.currentTarget.style.background = 'none'; }}
              >
                <div style={{ color: '#111827' }}>{displayName(f)}</div>
                <div style={{ color: '#9CA3AF', fontSize: '0.75rem' }}>{f.department || f.email || ''}</div>
              </button>
            ))}
          </div>
        )}
      </div>
      <div style={{ fontSize: '0.75rem', color: '#9CA3AF', marginTop: 6 }}>
        Click the field to browse faculty; pick as many co-authors as needed.
      </div>
    </div>
  );
}

/**
 * Co-authors from outside the institution, added one at a time. A single
 * comma-separated line could not be corrected without retyping the rest, and
 * gave no signal that more than one name was allowed; each name is committed
 * to its own chip on Enter, Tab, a comma, or when the field loses focus.
 */
function ExternalCoAuthorInput({ value, onChange }) {
  const [draft, setDraft] = useState('');

  // Names are matched case-insensitively so "dela cruz" cannot be added
  // beside "Dela Cruz", but the spelling the user typed is what is kept.
  const commit = (raw) => {
    const name = raw.trim().replace(/,+$/, '').trim();
    if (!name) return true;
    const dup = value.some(v => v.toLowerCase() === name.toLowerCase());
    if (!dup) onChange([...value, name]);
    setDraft('');
    return !dup;
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',' || (e.key === 'Tab' && draft.trim())) {
      // Enter would submit the surrounding form, and Tab would leave the
      // field, before the name in the box ever became a chip.
      e.preventDefault();
      commit(draft);
    } else if (e.key === 'Backspace' && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  // Pasting "Jane Dela Cruz, Mark Santos" adds both rather than one long name.
  const handlePaste = (e) => {
    const text = e.clipboardData.getData('text');
    if (!text.includes(',')) return;
    e.preventDefault();
    const names = text.split(',').map(t => t.trim()).filter(Boolean);
    const seen = new Set(value.map(v => v.toLowerCase()));
    const added = [];
    for (const n of names) {
      if (seen.has(n.toLowerCase())) continue;
      seen.add(n.toLowerCase());
      added.push(n);
    }
    if (added.length) onChange([...value, ...added]);
  };

  return (
    <div>
      {value.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
          {value.map((name, i) => (
            <CoAuthorChip
              key={`${name}-${i}`}
              label={name}
              tone="external"
              onRemove={() => onChange(value.filter((_, j) => j !== i))}
            />
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8 }}>
        <input
          type="text"
          className="form-input"
          value={draft}
          placeholder="Co-author outside EVSU, e.g. Jane Dela Cruz"
          onChange={e => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onBlur={() => commit(draft)}
        />
        <button
          type="button"
          className="btn btn--outline"
          onClick={() => commit(draft)}
          disabled={!draft.trim()}
        >
          <i className="fas fa-plus" /> Add
        </button>
      </div>
      <div style={{ fontSize: '0.75rem', color: '#9CA3AF', marginTop: 6 }}>
        Press Enter or comma to add another name.
      </div>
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
  const [typeFilter, setTypeFilter] = useState('');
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
    if (typeFilter) q.set('type', typeFilter);

    api.get(`/publications?${q}`)
      .then(r => setData(r.data))
      .catch(e => setError(e.response?.data?.error || 'Failed to load publications.'))
      .finally(() => setLoading(false));
  }, [page, debSearch, status, typeFilter]);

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
      publication_type: p.publication_type || 'journal_article',
      journal_name: p.journal_name || '',
      volume_no: p.volume_no || '',
      issue_no: p.issue_no || '',
      publisher: p.publisher || '',
      isbn: p.isbn || '',
      index_types: parseIndexTypes(p.index_type).length
        ? parseIndexTypes(p.index_type)
        : ['non_indexed'],
      status: p.status || 'ongoing',
      publication_year: p.publication_year || new Date().getFullYear(),
      url: p.url || '',
      co_author_links: parseCoAuthorLinks(p),
      external_co_authors: parseExternalCoAuthors(p.co_authors),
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
      // The column holds 500 characters and the server truncates silently,
      // which would cut the last name in half rather than reject the list.
      const externalCoAuthors = form.external_co_authors.join(', ');
      if (externalCoAuthors.length > 500)
        throw new Error('Too many other co-authors — the list must be under 500 characters.');

      const payload = {
        title: form.title.trim(),
        publication_type: form.publication_type,
        index_type: form.index_types,
        status: form.status,
        publication_year: form.publication_year ? parseInt(form.publication_year) : null,
        // Sent even when empty: on PATCH an omitted field means "leave as is",
        // so clearing the box has to travel as an empty string to stick.
        url: form.url.trim(),
        co_author_ids: form.co_author_links.map(v => v.id),
        co_authors: externalCoAuthors,
      };
      // Only the fields the chosen type owns are sent; the server clears the rest.
      for (const f of TYPE_FIELDS[form.publication_type] || [])
        payload[f] = form[f].trim() || null;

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
          <h1 className="content__title">Research Outputs</h1>
          <p className="content__subtitle">Track your publications, conference presentations, dissemination activities, and commercialized outputs.</p>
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
        <button className={`tabs__item${tab === 'presentations' ? ' active' : ''}`} onClick={() => setTab('presentations')}>
          Presentations
        </button>
        <button className={`tabs__item${tab === 'dissemination' ? ' active' : ''}`} onClick={() => setTab('dissemination')}>
          Dissemination
        </button>
        <button className={`tabs__item${tab === 'commercialization' ? ' active' : ''}`} onClick={() => setTab('commercialization')}>
          Commercialization
        </button>
      </div>

      {tab === 'presentations' ? (
        <PresentationsSection user={user} />
      ) : tab === 'dissemination' ? (
        <DisseminationSection user={user} />
      ) : tab === 'commercialization' ? (
        <CommercializationSection user={user} />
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

            {/* Type filter */}
            <div className="cluster__grow" style={{ flexBasis: '10rem', maxWidth: '14rem', position: 'relative' }}>
              <select
                className="form-input"
                value={typeFilter}
                onChange={e => { setTypeFilter(e.target.value); setPage(1); }}
                style={{ appearance: 'none', paddingRight: 32, minWidth: 130 }}
              >
                <option value="">All Types</option>
                {Object.entries(PUBLICATION_TYPES).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
              <i className="fas fa-chevron-down" style={{
                position: 'absolute', right: 11, top: '50%', transform: 'translateY(-50%)',
                color: '#9CA3AF', fontSize: '0.7rem', pointerEvents: 'none',
              }} />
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
                    {['Title', 'Type', 'Co-Author(s)', 'Indexing', 'Year', 'Status', isReviewer ? 'Faculty' : '', 'Created', canCreate || isReviewer ? 'Actions' : ''].filter(Boolean).map(h => (
                      <th key={h} style={{ paddingLeft: 16, paddingRight: 16 }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={8 + (isReviewer ? 1 : 0) + (canCreate || isReviewer ? 1 : 0)} style={{ padding: 40, textAlign: 'center' }}>
                        <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
                      </td>
                    </tr>
                  ) : pubs.length === 0 ? (
                    <tr>
                      <td colSpan={8 + (isReviewer ? 1 : 0) + (canCreate || isReviewer ? 1 : 0)} style={{ padding: 48, textAlign: 'center', color: '#9CA3AF' }}>
                        <i className="fas fa-book" style={{ fontSize: '2rem', display: 'block', marginBottom: 8, opacity: 0.3 }} />
                        No publications found
                      </td>
                    </tr>
                  ) : pubs.map((p, i) => (
                    <tr key={p.id}>
                      {/* Sequential display number — not the database id */}
                      <td className="table__rownum" style={{ paddingLeft: 24, paddingRight: 16 }}>{rowNumber(i, meta)}</td>
                      <td style={{ paddingLeft: 16, paddingRight: 16, maxWidth: 300 }}>
                        {/* Only a publication with a URL is a link — without one
                            the title was still styled as one and went nowhere. */}
                        {p.url ? (
                          <a href={p.url} target="_blank" rel="noopener noreferrer" style={{ color: '#0891B2', textDecoration: 'none' }}>
                            {p.title}
                          </a>
                        ) : (
                          <span style={{ color: '#111827' }}>{p.title}</span>
                        )}
                        {/* Where it appeared — whichever of the type's fields were filled in. */}
                        {sourceLine(p) && (
                          <div style={{ color: '#9CA3AF', fontSize: '0.75rem', marginTop: 2 }}>{sourceLine(p)}</div>
                        )}
                      </td>
                      <td><TypeBadge type={p.publication_type} /></td>
                      {/* Faculty co-authors first, then anyone from outside. */}
                      <td style={{ color: '#6B7280', fontSize: '0.875rem' }}>
                        {[p.co_author_names, p.co_authors].filter(Boolean).join(', ') || '—'}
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
                            {(isReviewer || p.instructor_id === user?.instructor_id) && (
                              <button
                                className="btn btn--ghost btn--icon btn--sm"
                                title="Edit"
                                style={{ border: 'none', color: '#374151' }}
                                onClick={() => openEditModal(p)}
                              >
                                <i className="fas fa-pencil" />
                              </button>
                            )}
                            {(isReviewer || p.instructor_id === user?.instructor_id) && (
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
                <label className="form-label">Publication Type *</label>
                <div style={{ position: 'relative' }}>
                  <select
                    className="form-input"
                    value={form.publication_type}
                    onChange={handleFormChange('publication_type')}
                    style={{ appearance: 'none', paddingRight: 32 }}
                  >
                    {Object.entries(PUBLICATION_TYPES).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                  <i className="fas fa-chevron-down" style={{
                    position: 'absolute', right: 11, top: '50%', transform: 'translateY(-50%)',
                    color: '#9CA3AF', fontSize: '0.7rem', pointerEvents: 'none',
                  }} />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Title *</label>
                <input
                  type="text"
                  className="form-input"
                  value={form.title}
                  onChange={handleFormChange('title')}
                  required
                  placeholder={form.publication_type === 'journal_article' ? 'Article title' : form.publication_type === 'book_chapter' ? 'Chapter title' : 'Book title'}
                />
              </div>

              {/* Journal Article: the article's home in the journal. */}
              {form.publication_type === 'journal_article' && (
                <>
                  <div className="form-group">
                    <label className="form-label">Journal Name</label>
                    <input
                      type="text"
                      className="form-input"
                      value={form.journal_name}
                      onChange={handleFormChange('journal_name')}
                      placeholder="e.g. Philippine Journal of Science"
                    />
                  </div>
                  <div className="form-row">
                    <div className="form-group" style={{ flex: 1 }}>
                      <label className="form-label">Volume No.</label>
                      <input
                        type="text"
                        className="form-input"
                        value={form.volume_no}
                        onChange={handleFormChange('volume_no')}
                        placeholder="e.g. 12"
                      />
                    </div>
                    <div className="form-group" style={{ flex: 1 }}>
                      <label className="form-label">Issue No.</label>
                      <input
                        type="text"
                        className="form-input"
                        value={form.issue_no}
                        onChange={handleFormChange('issue_no')}
                        placeholder="e.g. 3"
                      />
                    </div>
                  </div>
                </>
              )}

              {/* Edited Book Chapter and Book: who published it. */}
              {(form.publication_type === 'book_chapter' || form.publication_type === 'book') && (
                <div className="form-group">
                  <label className="form-label">Publisher</label>
                  <input
                    type="text"
                    className="form-input"
                    value={form.publisher}
                    onChange={handleFormChange('publisher')}
                    placeholder="e.g. Springer Nature"
                  />
                </div>
              )}

              {/* A standalone book carries an ISBN; a chapter does not. */}
              {form.publication_type === 'book' && (
                <div className="form-group">
                  <label className="form-label">ISBN</label>
                  <input
                    type="text"
                    className="form-input"
                    value={form.isbn}
                    onChange={handleFormChange('isbn')}
                    placeholder="e.g. 978-3-16-148410-0"
                  />
                </div>
              )}

              <div className="form-group">
                <label className="form-label">Co-Author(s) — Faculty</label>
                <CoAuthorPicker
                  value={form.co_author_links}
                  onChange={links => setForm(f => ({ ...f, co_author_links: links }))}
                  excludeId={selectedPub ? selectedPub.instructor_id : user?.instructor_id}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Other Co-Author(s)</label>
                <ExternalCoAuthorInput
                  value={form.external_co_authors}
                  onChange={names => setForm(f => ({ ...f, external_co_authors: names }))}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Indexing *</label>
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
                <div style={{ color: '#9CA3AF', fontSize: '0.75rem', marginTop: 2 }}>
                  Select all that apply — a paper in both Scopus and Web of Science shows both.
                </div>
              </div>

              <div className="form-row">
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
    api.get('/dissemination?per_page=100&exclude_type=conference_presentation')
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
      type: r.type || 'patent',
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
