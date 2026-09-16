import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '../../contexts/AuthContext.jsx';
import { facultyApi } from '../../api/facultyApi';
import { publicationsApi } from '../../api/publicationsApi';
import FlashMessage from '../../components/ui/FlashMessage.jsx';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmDialog from '../../components/ui/ConfirmDialog.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import RequestCertificateModal from '../../components/certificates/RequestCertificateModal.jsx';
import { PUBLICATION_TYPES, PUBLICATION_STATUSES, PUBLICATION_UTILIZATIONS, PUBLICATION_INDEX_TYPES, PUBLICATION_INDEX_COLORS, parseIndexTypes } from '../../utils/constants.js';
import { rowNumber } from '../../utils/helpers.js';
import VerificationBadge from '../../components/ui/VerificationBadge.jsx';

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
  // The exact day the work was published. The year the reports group by is
  // derived from it server-side, so the form only asks for the date.
  publication_date: '',
  publication_status: 'published',
  utilization: 'none',
  url: '',
  // Co-authors who hold a faculty account, as [{ id, name }] — see
  // CoAuthorPicker. Co-authors from outside the institution have no account
  // to link to, so they are kept as [{ name, school }] — both halves are
  // required — and flattened to the API's comma-separated `co_authors`
  // string of "Full Name (School)" entries on save.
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
 * string of "Full Name (School)" entries (there is no record to link them to);
 * the form edits them as a list of { name, school }.
 *
 * The split only cuts at commas outside the parentheses, so a school whose own
 * name contains one ("UP Tacloban, Leyte") survives the round trip. Entries
 * saved before the school became required come back with an empty school, and
 * the form makes the author fill it in before it will save again.
 */
function parseExternalCoAuthors(value) {
  const entries = [];
  let depth = 0;
  let current = '';
  for (const ch of String(value || '')) {
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) { entries.push(current); current = ''; }
    else current += ch;
  }
  entries.push(current);

  return entries
    .map(e => e.trim())
    .filter(Boolean)
    .map(entry => {
      const match = /^(.*?)\s*\(\s*(.*?)\s*\)$/.exec(entry);
      return match
        ? { name: match[1].trim(), school: match[2].trim() }
        : { name: entry, school: '' };
    });
}

/** The one-line form of an outside co-author, as the API stores it. */
const formatExternalCoAuthor = (a) => `${a.name} (${a.school})`;

function displayName(u) {
  if (u.first_name || u.last_name)
    return [u.first_name, u.last_name].filter(Boolean).join(' ');
  return u.email?.split('@')[0] || 'User';
}

/** The multipart body the upload route expects: one file on the "document" field. */
function toFileData(file) {
  const data = new FormData();
  data.append('document', file);
  return data;
}

/** Today as 'YYYY-MM-DD', for the date field's ceiling. */
const todayISO = () => new Date().toISOString().slice(0, 10);

/**
 * A date column value as the date input wants it. MySQL hands back either a
 * 'YYYY-MM-DD' string or a Date, and toISOString() on a Date parsed in local
 * time can slip to the previous day, so the string is cut rather than re-parsed.
 */
function toDateInput(value) {
  if (!value) return '';
  if (typeof value === 'string') return value.slice(0, 10);
  return new Date(value).toISOString().slice(0, 10);
}

/** Human-readable file size for the attachment line. */
function fmtBytes(bytes) {
  if (!bytes) return '';
  const kb = bytes / 1024;
  return kb < 1024 ? `${Math.round(kb)} KB` : `${(kb / 1024).toFixed(1)} MB`;
}

function fmtDate(ds) {
  if (!ds) return '—';
  return new Date(ds).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
}

/* One badge per index the paper sits in — a combination shows both. */
function IndexBadge({ indexType }) {
  const types = parseIndexTypes(indexType);
  if (types.length === 0) return <span style={{ color: 'var(--text-muted)' }}>—</span>;
  return (
    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
      {types.map(t => {
        const cfg = PUBLICATION_INDEX_COLORS[t] || { bg: 'var(--border-color-subtle)', color: 'var(--text-muted)' };
        return (
          <span key={t} style={{
            background: cfg.bg, color: cfg.color,
            padding: '3px 10px', borderRadius: 'var(--radius-full)',
            fontSize: 'var(--text-xs)', fontWeight: 600, whiteSpace: 'nowrap',
          }}>{PUBLICATION_INDEX_TYPES[t] || t}</span>
        );
      })}
    </div>
  );
}

function TypeBadge({ type }) {
  const label = PUBLICATION_TYPES[type] || PUBLICATION_TYPES.journal_article;
  return (
    <span style={{
      background: 'var(--border-color-subtle)', color: 'var(--text-secondary)',
      padding: '3px 10px', borderRadius: 'var(--radius-full)',
      fontSize: 'var(--text-xs)', fontWeight: 600, whiteSpace: 'nowrap',
    }}>{label}</span>
  );
}

/* ── Table columns ──
 * A journal article, a chapter and a book are described by different
 * bibliographic fields, so the table shows the columns of whichever type is
 * filtered for rather than one set of columns that is half empty on every
 * row. With no type filter the union is shown, with Publication Type naming
 * which row is which.
 *
 * Long values clip to one line and carry the full text in `title`.
 */
const CELL_CLIP = 40;

function CellText({ value, max = CELL_CLIP }) {
  if (value === null || value === undefined || String(value).trim() === '') {
    return <span style={{ color: 'var(--text-muted)' }}>—</span>;
  }
  const text = String(value);
  return (
    <span title={text} style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
      {text.length > max ? `${text.slice(0, max).trimEnd()}…` : text}
    </span>
  );
}

const COLUMNS = {
  type:         { label: 'Publication Type', minWidth: 140, render: p => <TypeBadge type={p.publication_type} /> },
  title:        { label: 'Title', minWidth: 260, render: p => (
                    <span title={p.title} style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{p.title}</span>
                  ) },
  journal_name: { label: 'Journal Name', minWidth: 190, render: p => <CellText value={p.journal_name} /> },
  volume_no:    { label: 'Volume No.', minWidth: 100, render: p => <CellText value={p.volume_no} max={12} /> },
  issue_no:     { label: 'Issue No.', minWidth: 100, render: p => <CellText value={p.issue_no} max={12} /> },
  publisher:    { label: 'Publisher', minWidth: 190, render: p => <CellText value={p.publisher} /> },
  isbn:         { label: 'ISBN', minWidth: 140, render: p => <CellText value={p.isbn} max={20} /> },
  // The two co-author lists stay apart: one is linked to faculty records, the
  // other is typed text naming an outside author and their school.
  co_faculty:   { label: 'Co-Author(s) — Faculty', minWidth: 190, render: p => <CellText value={p.co_author_names} max={60} /> },
  co_external:  { label: 'Other Co-Author(s) from another School', minWidth: 230, render: p => <CellText value={p.co_authors} max={60} /> },
  indexing:     { label: 'Indexing', minWidth: 150, render: p => <IndexBadge indexType={p.index_type} /> },
  // The exact date once there is one; rows filed before the date was asked
  // for still show their year.
  date:         { label: 'Date Published', minWidth: 130, nowrap: true,
                  render: p => (p.publication_date ? fmtDate(p.publication_date) : (p.publication_year || '—')) },
  status:       { label: 'Status', minWidth: 130, render: p => (
                    <span className="badge badge--sm" style={{
                      background: (p.publication_status || 'published') === 'published' ? 'var(--color-success-light)' : 'var(--color-warning-light)',
                      color: (p.publication_status || 'published') === 'published' ? 'var(--color-success)' : 'var(--color-warning)',
                    }}>{PUBLICATION_STATUSES[p.publication_status || 'published']}</span>
                  ) },
  // Only published papers count; what varies after that is what became of it.
  utilization:  { label: 'Utilization', minWidth: 140, render: p => <StatusBadge status={p.utilization || 'none'} /> },
  verification: { label: 'Verification', minWidth: 150, render: p => <VerificationBadge record={p} /> },
  url:          { label: 'URL', minWidth: 150, render: p => (p.url ? (
                    <a href={p.url} target="_blank" rel="noopener noreferrer" title={p.url}
                       style={{ color: '#0891B2', fontSize: '0.8125rem', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <i className="fas fa-link" style={{ fontSize: '0.7rem' }} /> Open
                    </a>
                  ) : <span style={{ color: 'var(--text-muted)' }}>—</span>) },
  file:         { label: 'PDF File', minWidth: 170, render: p => (p.file_path ? (
                    <a href={`/${p.file_path}`} target="_blank" rel="noopener noreferrer" title={p.file_name || 'PDF'}
                       style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--color-primary)', fontSize: '0.8125rem', fontWeight: 600 }}>
                      <i className="fas fa-file-pdf" />
                      <span style={{ maxWidth: 130, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {p.file_name || 'PDF'}
                      </span>
                    </a>
                  ) : <span style={{ color: 'var(--text-muted)' }}>—</span>) },
};

const COMMON_TAIL = ['co_faculty', 'co_external', 'indexing', 'status', 'date', 'utilization', 'verification', 'url', 'file'];

const TYPE_COLUMNS = {
  journal_article: ['type', 'title', 'journal_name', 'volume_no', 'issue_no', ...COMMON_TAIL],
  book_chapter:    ['title', 'publisher', ...COMMON_TAIL],
  book:            ['title', 'publisher', 'isbn', ...COMMON_TAIL],
};

/** No type filter: every bibliographic column, with the type named. */
const ALL_TYPE_COLUMNS = [
  'type', 'title', 'journal_name', 'volume_no', 'issue_no', 'publisher', 'isbn', ...COMMON_TAIL,
];

const columnsFor = (typeFilter) => TYPE_COLUMNS[typeFilter] || ALL_TYPE_COLUMNS;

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
    ? { bg: 'var(--color-info-light)', fg: 'var(--color-info)', border: 'var(--color-info)' }
    : { bg: 'var(--border-color-subtle)', fg: 'var(--text-secondary)', border: 'var(--border-color)' };
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 6,
      background: c.bg, color: c.fg, border: `1px solid ${c.border}`,
      borderRadius: 'var(--radius-full)', padding: '3px 6px 3px 10px',
      fontSize: 'var(--text-sm)', fontWeight: 500,
    }}>
      {label}
      <button
        type="button"
        onClick={onRemove}
        title={`Remove ${label}`}
        style={{
          border: 'none', background: 'none', cursor: 'pointer',
          color: c.fg, padding: 0, lineHeight: 1, fontSize: 'var(--text-xs)',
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
      facultyApi.list({ ...(q ? { search: q } : {}), per_page: 50 })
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
  const [draft, setDraft] = useState({ name: '', school: '' });

  // Commas and parentheses are what separate one co-author from the next, and
  // a name from its school, in the single column these are stored in — so they
  // are stripped rather than allowed to break the line apart on the way back.
  const clean = (raw) => raw.replace(/[(),]/g, ' ').replace(/\s+/g, ' ').trim();

  // A co-author is only added once both halves are filled in: an attribution
  // without a school is exactly what this field exists to prevent.
  // Names are matched case-insensitively so "dela cruz" cannot be added beside
  // "Dela Cruz", but the spelling the user typed is what is kept.
  const commit = () => {
    const name = clean(draft.name);
    const school = clean(draft.school);
    if (!name || !school) return false;
    const dup = value.some(v => v.name.toLowerCase() === name.toLowerCase());
    if (!dup) onChange([...value, { name, school }]);
    setDraft({ name: '', school: '' });
    return !dup;
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      // Enter would submit the surrounding form before the pair in the boxes
      // ever became a chip.
      e.preventDefault();
      commit();
    } else if (e.key === 'Backspace' && !draft.name && !draft.school && value.length) {
      onChange(value.slice(0, -1));
    }
  };

  const upd = (key) => (e) => setDraft(d => ({ ...d, [key]: e.target.value }));
  const ready = draft.name.trim() && draft.school.trim();

  return (
    <div>
      {value.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
          {value.map((a, i) => (
            <CoAuthorChip
              key={`${a.name}-${i}`}
              label={a.school ? `${a.name} · ${a.school}` : `${a.name} · school missing`}
              tone="external"
              onRemove={() => onChange(value.filter((_, j) => j !== i))}
            />
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <input
          type="text"
          className="form-input"
          style={{ flex: '1 1 12rem' }}
          value={draft.name}
          placeholder="Full name, e.g. Jane Dela Cruz"
          onChange={upd('name')}
          onKeyDown={handleKeyDown}
          onBlur={() => { if (ready) commit(); }}
        />
        <input
          type="text"
          className="form-input"
          style={{ flex: '1 1 12rem' }}
          value={draft.school}
          placeholder="School, e.g. Leyte Normal University"
          onChange={upd('school')}
          onKeyDown={handleKeyDown}
          onBlur={() => { if (ready) commit(); }}
        />
        <button
          type="button"
          className="btn btn--outline"
          onClick={commit}
          disabled={!ready}
        >
          <i className="fas fa-plus" /> Add
        </button>
      </div>
      <div style={{ fontSize: '0.75rem', color: '#9CA3AF', marginTop: 6 }}>
        Both the full name and the school are required. Press Enter to add another co-author.
      </div>
    </div>
  );
}

// Local StatusBadge removed — use the shared component/ui/StatusBadge instead.

export default function PublicationList() {
  const { user } = useAuth();
  const isFaculty = user?.role === 'faculty';
  const isReviewer = ['admin', 'coordinator'].includes(user?.role);
  const canCreate = isFaculty;

  const [search, setSearch] = useState('');
  const [utilization, setUtilization] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [page, setPage] = useState(1);

  // The table's columns follow the type being filtered for: an article shows
  // journal/volume/issue, a chapter and a book show the publisher (and the
  // book its ISBN). See COLUMNS above.
  const columns = columnsFor(typeFilter);
  const columnCount = 1 + columns.length + (isReviewer ? 1 : 0) + (canCreate || isReviewer ? 1 : 0);
  const tableMinWidth = 90
    + columns.reduce((w, k) => w + (COLUMNS[k].minWidth || 140), 0)
    + (isReviewer ? 140 : 0)
    + ((canCreate || isReviewer) ? 110 : 0);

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

  // The PDF the modal is about to send, and whether the one already on the
  // record is to be dropped. Both are cleared with the rest of the form.
  const [pubFile, setPubFile] = useState(null);
  const [removeFile, setRemoveFile] = useState(false);

  const [confirm, setConfirm] = useState(null);
  const [actionError, setActionError] = useState('');
  const [certModalPub, setCertModalPub] = useState(null);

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
    if (utilization) q.set('utilization', utilization);
    if (typeFilter) q.set('type', typeFilter);

    publicationsApi.list(Object.fromEntries(q))
      .then(r => setData(r.data))
      .catch(e => setError(e.response?.data?.error || 'Failed to load publications.'))
      .finally(() => setLoading(false));
  }, [page, debSearch, utilization, typeFilter]);

  useEffect(() => { fetchPublications(); }, [fetchPublications]);
  useEffect(() => { document.title = 'Publications | EVSU RMEIMS'; }, []);

  const pubs = data?.data || [];

  // The PDF already filed against the record being edited, if any. A new
  // publication has none until it has been saved.
  const existingFile = modalMode === 'edit' && selectedPub?.file_path
    ? { name: selectedPub.file_name || 'Publication PDF', size: selectedPub.file_size }
    : null;
  const meta = data?.meta || {};

  const resetForm = () => {
    setForm(emptyForm);
    setPubFile(null);
    setRemoveFile(false);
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
      publication_date: toDateInput(p.publication_date),
      publication_status: p.publication_status || 'published',
      utilization: p.utilization || 'none',
      url: p.url || '',
      co_author_links: parseCoAuthorLinks(p),
      external_co_authors: parseExternalCoAuthors(p.co_authors),
    });
    setPubFile(null);
    setRemoveFile(false);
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
      const isPublished = form.publication_status === 'published';
      if (isPublished && !form.publication_date)
        throw new Error('Date published is required once the paper is published.');
      if (form.publication_date && (form.publication_date < '1900-01-01' || form.publication_date > todayISO()))
        throw new Error('Date published must be between 1900 and today.');
      // A co-author from outside the institution is only an attribution once
      // both halves are there. Rows saved before the school became required
      // come back with it blank, so the check runs on edit, not just on add.
      const missingSchool = form.external_co_authors.filter(a => !a.school.trim());
      if (missingSchool.length)
        throw new Error(`Give the school of ${missingSchool.map(a => a.name).join(', ')} — every other co-author needs a full name and a school.`);
      // The column holds 500 characters and the server truncates silently,
      // which would cut the last name in half rather than reject the list.
      const externalCoAuthors = form.external_co_authors.map(formatExternalCoAuthor).join(', ');
      if (externalCoAuthors.length > 500)
        throw new Error('Too many other co-authors — the list must be under 500 characters.');

      const payload = {
        title: form.title.trim(),
        publication_type: form.publication_type,
        index_type: form.index_types,
        publication_date: form.publication_date,
        publication_status: form.publication_status,
        utilization: form.utilization,
        // Sent even when empty: on PATCH an omitted field means "leave as is",
        // so clearing the box has to travel as an empty string to stick.
        url: form.url.trim(),
        co_author_ids: form.co_author_links.map(v => v.id),
        co_authors: externalCoAuthors,
      };
      // Only the fields the chosen type owns are sent; the server clears the rest.
      for (const f of TYPE_FIELDS[form.publication_type] || [])
        payload[f] = form[f].trim() || null;

      // The record is saved first, then its PDF: the upload is addressed to a
      // publication id, which a new record only has once it exists. A file that
      // fails to upload leaves the saved record in place and says so, rather
      // than pretending nothing was saved.
      let pubId = selectedPub?.id;
      if (modalMode === 'create') {
        const res = await publicationsApi.create(payload);
        pubId = res.data.id;
        setFormSuccess('Publication created successfully.');
      } else if (selectedPub) {
        await publicationsApi.update(selectedPub.id, payload);
        setFormSuccess('Publication updated successfully.');
      }

      try {
        if (pubFile) await publicationsApi.uploadDocument(pubId, toFileData(pubFile));
        else if (removeFile) await publicationsApi.removeDocument(pubId);
      } catch (uploadErr) {
        fetchPublications();
        setFormSuccess('');
        throw new Error(
          (uploadErr.response?.data?.error || 'The file could not be uploaded.') +
          ' The publication itself was saved.'
        );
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
          await publicationsApi.remove(p.id);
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
          <h1 className="content__title">Publication</h1>
          <p className="content__subtitle">Track your journal articles, books, and book chapters.</p>
        </div>
        {canCreate && (
          <button className="btn btn--primary" onClick={openCreateModal}>
            <i className="fas fa-plus" /> Add Publication
          </button>
        )}
      </div>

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

            {/* Utilization filter — every publication is Completed, so what is
                worth narrowing on is what became of it afterwards. */}
            <div className="cluster__grow" style={{ flexBasis: '9rem', maxWidth: '14rem', position: 'relative' }}>
              <select
                className="form-input"
                value={utilization}
                onChange={e => { setUtilization(e.target.value); setPage(1); }}
                style={{ appearance: 'none', paddingRight: 32, minWidth: 130 }}
              >
                <option value="">All Publications</option>
                {Object.entries(PUBLICATION_UTILIZATIONS).map(([k, v]) => (
                  <option key={k} value={k}>{v}</option>
                ))}
              </select>
              <i className="fas fa-chevron-down" style={{
                position: 'absolute', right: 11, top: '50%', transform: 'translateY(-50%)',
                color: '#9CA3AF', fontSize: '0.7rem', pointerEvents: 'none',
              }} />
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
              <table className="table" style={{ minWidth: tableMinWidth }}>
                <thead>
                  <tr>
                    <th className="table__rownum" style={{ paddingLeft: 24, paddingRight: 16 }}>#</th>
                    {columns.map(key => (
                      <th key={key} style={{ paddingLeft: 16, paddingRight: 16, minWidth: COLUMNS[key].minWidth }}>
                        {COLUMNS[key].label}
                      </th>
                    ))}
                    {isReviewer && <th style={{ paddingLeft: 16, paddingRight: 16 }}>Faculty</th>}
                    {(canCreate || isReviewer) && <th style={{ paddingLeft: 16, paddingRight: 16 }}>Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={columnCount} style={{ padding: 40, textAlign: 'center' }}>
                        <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
                      </td>
                    </tr>
                  ) : pubs.length === 0 ? (
                    <tr>
                      <td colSpan={columnCount} style={{ padding: 48, textAlign: 'center', color: '#9CA3AF' }}>
                        <i className="fas fa-book" style={{ fontSize: '2rem', display: 'block', marginBottom: 8, opacity: 0.3 }} />
                        No publications found
                      </td>
                    </tr>
                  ) : pubs.map((p, i) => (
                    <tr key={p.id}>
                      {/* Sequential display number — not the database id */}
                      <td className="table__rownum" style={{ paddingLeft: 24, paddingRight: 16 }}>{rowNumber(i, meta)}</td>

                      {/* The filtered type's own columns, in form order */}
                      {columns.map(key => (
                        <td
                          key={key}
                          style={{
                            paddingLeft: 16, paddingRight: 16,
                            maxWidth: COLUMNS[key].minWidth ? COLUMNS[key].minWidth + 80 : undefined,
                            whiteSpace: COLUMNS[key].nowrap ? 'nowrap' : undefined,
                            color: '#6B7280', fontSize: '0.875rem',
                          }}
                        >
                          {COLUMNS[key].render(p)}
                        </td>
                      ))}

                      {isReviewer && (
                        <td style={{ color: '#6B7280', fontSize: '0.875rem' }}>
                          {displayName(p)}
                        </td>
                      )}
                      {(canCreate || isReviewer) && (
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                            {(isReviewer || p.instructor_id === user?.instructor_id) && (p.publication_status || 'published') === 'published' && (
                              <button
                                className="btn btn--ghost btn--icon btn--sm"
                                title="Request Research Certificate"
                                style={{ border: 'none', color: 'var(--color-primary)' }}
                                onClick={() => setCertModalPub(p)}
                              >
                                <i className="fas fa-certificate" />
                              </button>
                            )}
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
                <label className="form-label">Other Co-Author(s) — Full Name and School</label>
                <ExternalCoAuthorInput
                  value={form.external_co_authors}
                  onChange={authors => setForm(f => ({ ...f, external_co_authors: authors }))}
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
                  <label className="form-label">Publication Status *</label>
                  <select className="form-input" value={form.publication_status} onChange={handleFormChange('publication_status')}>
                    {Object.entries(PUBLICATION_STATUSES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                  <div style={{ color: '#9CA3AF', fontSize: '0.75rem', marginTop: 2 }}>
                    Only a published paper counts in reports and compliance.
                  </div>
                </div>
              </div>

              <div className="form-row">
                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label">Date Published{form.publication_status === 'published' ? ' *' : ''}</label>
                  <input
                    type="date"
                    className="form-input"
                    value={form.publication_date}
                    onChange={handleFormChange('publication_date')}
                    min="1900-01-01"
                    max={todayISO()}
                    required={form.publication_status === 'published'}
                  />
                  <div style={{ color: '#9CA3AF', fontSize: '0.75rem', marginTop: 2 }}>
                    The exact date of publication, as printed on the work.
                  </div>
                </div>

                <div className="form-group" style={{ flex: 1 }}>
                  <label className="form-label">Utilization</label>
                  <div style={{ position: 'relative' }}>
                    <select
                      className="form-input"
                      value={form.utilization}
                      onChange={handleFormChange('utilization')}
                      style={{ appearance: 'none', paddingRight: 32 }}
                    >
                      {Object.entries(PUBLICATION_UTILIZATIONS).map(([k, v]) => (
                        <option key={k} value={k}>{v}</option>
                      ))}
                    </select>
                    <i className="fas fa-chevron-down" style={{
                      position: 'absolute', right: 11, top: '50%', transform: 'translateY(-50%)',
                      color: '#9CA3AF', fontSize: '0.7rem', pointerEvents: 'none',
                    }} />
                  </div>
                  <div style={{ color: '#9CA3AF', fontSize: '0.75rem', marginTop: 2 }}>
                    The publication itself is always Completed. Set this when the
                    output went further — transferred to a partner, or taken to market.
                  </div>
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

              {/* The paper itself. Optional, one PDF, replaced by uploading
                  again — the same rules the presentation documents follow. */}
              <div className="form-group">
                <label className="form-label">Publication File (PDF)</label>

                {existingFile && !pubFile && !removeFile ? (
                  <div style={{
                    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
                    padding: '10px 12px', borderRadius: 8,
                    border: '1px solid var(--border-color-subtle)', background: 'var(--bg-card-hover)',
                  }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                      <i className="fas fa-file-pdf" style={{ color: 'var(--color-danger)' }} />
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {existingFile.name}
                      </span>
                      {existingFile.size ? (
                        <span style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                          {fmtBytes(existingFile.size)}
                        </span>
                      ) : null}
                    </span>
                    <button
                      type="button"
                      className="btn btn--sm btn--ghost"
                      onClick={() => setRemoveFile(true)}
                    >
                      <i className="fas fa-times" /> Remove
                    </button>
                  </div>
                ) : (
                  <>
                    <input
                      type="file"
                      className="form-input"
                      accept="application/pdf"
                      onChange={e => { setPubFile(e.target.files?.[0] || null); setRemoveFile(false); }}
                    />
                    <div style={{ color: '#9CA3AF', fontSize: '0.75rem', marginTop: 2 }}>
                      Optional. PDF only, up to 10 MB.
                      {removeFile && ' The file already on this record will be removed when you save.'}
                    </div>
                  </>
                )}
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

          {/* Request Certificate Modal */}
          <RequestCertificateModal
            open={!!certModalPub}
            onClose={() => setCertModalPub(null)}
            publication={certModalPub}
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
