import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { facultyApi } from '../../api/facultyApi';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import { ACADEMIC_RANKS } from '../../utils/constants.js';
import { formatDate } from '../../utils/helpers.js';
import { useOrgUnits } from '../../hooks/useOrgUnits.js';
import { useFetch } from '../../hooks/useFetch.js';
import { useFilters } from '../../hooks/useFilters.js';
import { useAuth } from '../../contexts/AuthContext.jsx';
import LoadError from '../../components/ui/LoadError.jsx';

/* Rows per page — the roster only pages once it outgrows the chosen size.
   Capped at 100 because that is the server's own per_page ceiling. */
const PER_PAGE_OPTIONS = [25, 50, 100];
const DEFAULT_PER_PAGE = 25;
const DIRECTORY_FILTERS = {
  search: 'text', department: 'value', campus: 'value', academic_rank: 'value', status: 'value', sort: 'value',
};

/* ── helpers ── */
const AVATAR_COLORS = [
  '#8B1218', '#7B1FA2', '#1565C0', '#2E7D32', '#D84315',
  '#00838F', '#4527A0', '#6A1520', '#1B5E20', '#0D47A1',
];
function avatarColor(str = '') {
  const idx = [...str].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length;
  return AVATAR_COLORS[idx];
}
function getInitials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts[parts.length - 1]?.[0] || '')).toUpperCase() || '??';
}

/* Account standing — `is_active` comes back from the API as 1/0 (or null when
   the faculty record has no linked user account). */
function StatusPill({ active }) {
  const style = active
    ? { bg: '#D1FAE5', color: '#065F46', dot: '#059669', label: 'Active' }
    : { bg: '#F3F4F6', color: '#6B7280', dot: '#9CA3AF', label: 'Inactive' };
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      background: style.bg, color: style.color,
      borderRadius: 999, padding: '2px 8px',
      fontSize: '0.68rem', fontWeight: 700, whiteSpace: 'nowrap',
    }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: style.dot }} />
      {style.label}
    </span>
  );
}

/* The works panel that drops out of an expanded row: every submission by this
   faculty member with the status of each. Loaded lazily — the roster endpoint
   only carries counts, so the per-person detail is fetched on first expand. */
function FacultyWorks({ facultyId, researchBase }) {
  const [state, setState] = useState({ loading: true, error: '', proposals: [], completePaperIds: new Set() });

  useEffect(() => {
    let cancelled = false;
    facultyApi.find(facultyId)
      .then(r => {
        if (cancelled) return;
        const { proposals = [], completePapers = [] } = r.data || {};
        setState({
          loading: false, error: '',
          proposals,
          completePaperIds: new Set(completePapers.map(p => p.id)),
        });
      })
      .catch(e => {
        if (cancelled) return;
        setState(s => ({ ...s, loading: false, error: e.response?.data?.error || 'Failed to load works.' }));
      });
    return () => { cancelled = true; };
  }, [facultyId]);

  if (state.loading) {
    return (
      <div style={{ padding: '18px 24px', color: '#6B7280', fontSize: '0.85rem' }}>
        <i className="fas fa-circle-notch fa-spin" style={{ marginRight: 8 }} />Loading works…
      </div>
    );
  }
  if (state.error) {
    return <div style={{ padding: '18px 24px', color: 'var(--color-danger)', fontSize: '0.85rem' }}>{state.error}</div>;
  }
  if (state.proposals.length === 0) {
    return <div style={{ padding: '18px 24px', color: '#9CA3AF', fontSize: '0.85rem' }}>No research submissions yet.</div>;
  }

  return (
    <div style={{ padding: '14px 24px 18px' }}>
      <div className="table-scroll">
        <table className="table" style={{ background: 'transparent' }}>
          <thead>
            <tr>
              <th>Title</th>
              <th style={{ width: 140 }}>Type</th>
              <th style={{ width: 150 }}>Status</th>
              <th style={{ width: 150 }}>Progress</th>
              <th style={{ width: 120 }}>Submitted</th>
            </tr>
          </thead>
          <tbody>
            {state.proposals.map(p => (
              <tr key={p.id}>
                <td>
                  <Link to={`${researchBase}/${p.id}`} style={{ color: 'var(--color-primary)', fontWeight: 600 }}>
                    {p.title}
                  </Link>
                </td>
                <td style={{ fontSize: '0.75rem', color: '#6B7280' }}>
                  {state.completePaperIds.has(p.id) ? 'Complete Paper' : 'Proposal'}
                </td>
                <td><StatusBadge status={p.status} /></td>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <div style={{ flex: 1, height: 6, borderRadius: 999, background: '#E5E7EB', overflow: 'hidden' }}>
                      <div style={{ width: `${p.progress_percent || 0}%`, height: '100%', background: 'var(--color-primary)' }} />
                    </div>
                    <span style={{ fontSize: '0.72rem', color: '#6B7280', fontWeight: 600 }}>{p.progress_percent || 0}%</span>
                  </div>
                </td>
                <td style={{ fontSize: '0.75rem', color: '#6B7280', whiteSpace: 'nowrap' }}>
                  {formatDate(p.created_at)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ── Faculty Row ── */
function FacultyRow({ faculty, researchBase }) {
  const fullName = [faculty.first_name, faculty.last_name].filter(Boolean).join(' ');
  const initials = getInitials(fullName);
  const color = avatarColor(fullName);
  const isActive = Boolean(faculty.is_active);
  const [open, setOpen] = useState(false);

  const count = Number(faculty.proposals_count) || 0;

  return (
    <>
      {/* Clicking the row opens the works dropdown; the name still links
          through to the full profile. */}
      <tr
        onClick={() => setOpen(o => !o)}
        onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); setOpen(o => !o); } }}
        tabIndex={0}
        aria-expanded={open}
        style={{ cursor: 'pointer' }}
      >
        <td style={{ width: 34, textAlign: 'center', color: '#9CA3AF' }}>
          <i className={`fas fa-chevron-${open ? 'down' : 'right'}`} style={{ fontSize: '0.7rem' }} />
        </td>
        <td>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            {faculty.photo ? (
              <img
                src={`/uploads/photos/${faculty.photo}`}
                alt={fullName}
                style={{ width: 36, height: 36, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }}
              />
            ) : (
              <div style={{
                width: 36, height: 36, borderRadius: 8, flexShrink: 0,
                background: color, color: '#fff',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontWeight: 700, fontSize: '0.78rem', userSelect: 'none', letterSpacing: 0.5,
              }}>
                {initials}
              </div>
            )}
            <Link
              to={`/faculty/${faculty.id}`}
              onClick={e => e.stopPropagation()}
              style={{ fontWeight: 700, color: '#111827' }}
            >
              {fullName || '—'}
            </Link>
          </div>
        </td>
        <td>{faculty.academic_rank || '—'}</td>
        <td>{faculty.department || '—'}</td>
        <td>{faculty.campus || '—'}</td>
        <td>{faculty.email || '—'}</td>
        <td>{faculty.highest_degree || '—'}</td>
        <td>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 5,
            background: count ? '#EEF2FF' : '#F3F4F6', color: count ? '#3730A3' : '#9CA3AF',
            borderRadius: 999, padding: '2px 9px',
            fontSize: '0.68rem', fontWeight: 700, whiteSpace: 'nowrap',
          }}>
            <i className="fas fa-file-lines" style={{ fontSize: '0.62rem' }} />
            {count} work{count === 1 ? '' : 's'}
          </span>
        </td>
        <td><StatusPill active={isActive} /></td>
      </tr>

      {open && (
        <tr>
          <td colSpan={9} style={{ padding: 0, background: '#FAFAFA' }}>
            <FacultyWorks facultyId={faculty.id} researchBase={researchBase} />
          </td>
        </tr>
      )}
    </>
  );
}

/* ── Main Component ── */
export default function FacultyList() {
  const { user } = useAuth();
  const researchBase = user?.role === 'monitoring_viewer' ? '/monitoring/projects' : '/research';
  // Campuses and schools are admin-managed data (System Configuration).
  const { campusNames } = useOrgUnits();
  const filters = useFilters(DIRECTORY_FILTERS, { debounce: 300 });
  const { department, campus, academic_rank: rank, status, sort } = filters.values;
  const { search } = filters.inputs;
  const setSearch = value => filters.set('search', value);
  const setDepartment = value => filters.set('department', value);
  const setCampus = value => filters.set('campus', value);
  const setRank = value => filters.set('academic_rank', value);
  const setStatus = value => filters.set('status', value);
  const { setPage } = filters;
  const [perPage, setPerPage] = useState(DEFAULT_PER_PAGE);
  const { data, loading, error, refetch } = useFetch('/faculty', { ...filters.params, per_page: perPage });
  const { data: departmentData } = useFetch('/faculty/meta/departments');
  const departments = departmentData ?? [];
  const pageFaculty = data?.data ?? [];
  const total = data?.meta?.total ?? 0;
  const totalPages = Math.max(1, data?.meta?.last_page ?? 1);
  const safePage = Math.min(filters.page, totalPages);
  const pageStart = (safePage - 1) * perPage;
  const hasFilters = Boolean(search || filters.activeCount);
  useEffect(() => { document.title = 'Faculty Lists | EVSU RMEIMS'; }, []);
  useEffect(() => {
    if (data?.meta && filters.page > totalPages) setPage(totalPages);
  }, [data?.meta, filters.page, totalPages, setPage]);

  return (
    <div style={{ padding: '32px' }}>

      {/* ── Header ── */}
      <div className="content__header">
        <div>
          <h1 className="content__title">Faculty Lists</h1>
          <p className="content__subtitle">Roster of EVSU faculty eligible to present R&amp;D proposals and in-house papers.</p>
        </div>
      </div>

      {error && <LoadError message={error} onRetry={refetch} />}

      {/* ── Search + filters ── */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 16, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 260px', position: 'relative', maxWidth: 420 }}>
          <i className="fas fa-search" style={{
            position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)',
            color: '#9CA3AF', fontSize: '0.85rem', pointerEvents: 'none',
          }} />
          <input
            type="text"
            className="form-input"
            placeholder="Search faculty by name, department or email…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ paddingLeft: 38 }}
          />
        </div>

        <select
          className="form-select"
          value={department}
          onChange={e => setDepartment(e.target.value)}
          aria-label="Filter by department"
          style={{ flex: '0 1 200px' }}
        >
          <option value="">All Departments</option>
          {departments.map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
        </select>

        <select
          className="form-select"
          value={campus}
          onChange={e => setCampus(e.target.value)}
          aria-label="Filter by campus"
          style={{ flex: '0 1 160px' }}
        >
          <option value="">All Campuses</option>
          {campusNames.map(c => <option key={c} value={c}>{c}</option>)}
        </select>

        <select
          className="form-select"
          value={rank}
          onChange={e => setRank(e.target.value)}
          aria-label="Filter by academic rank"
          style={{ flex: '0 1 190px' }}
        >
          <option value="">All Ranks</option>
          {ACADEMIC_RANKS.map(r => <option key={r} value={r}>{r}</option>)}
        </select>

        <select
          className="form-select"
          value={status}
          onChange={e => setStatus(e.target.value)}
          aria-label="Filter by account status"
          style={{ flex: '0 1 140px' }}
        >
          <option value="">All Statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>

        <select className="form-input" aria-label="Sort by name" value={sort}
          onChange={event => filters.set('sort', event.target.value)} style={{ flex: '0 1 150px' }}>
          <option value="">Name A–Z</option>
          <option value="name_desc">Name Z–A</option>
        </select>
        {hasFilters && (
          <button type="button" className="btn btn--ghost btn--sm" onClick={filters.clear}>
            <i className="fas fa-xmark" style={{ marginRight: 6 }} />Clear
          </button>
        )}
      </div>

      {!loading && (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          gap: 12, marginBottom: 16, fontSize: '0.8rem', color: '#6B7280', flexWrap: 'wrap',
        }}>
          <span>
            {total > perPage ? (
              <>Showing <strong>{pageStart + 1}–{pageStart + pageFaculty.length}</strong> of {total} faculty</>
            ) : (
              <>Showing <strong>{total}</strong> faculty</>
            )}
          </span>

          {total > PER_PAGE_OPTIONS[0] && (
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, whiteSpace: 'nowrap' }}>
              Rows per page
              <select
                className="form-select"
                value={perPage}
                onChange={e => { setPerPage(Number(e.target.value)); setPage(1); }}
                style={{ width: 'auto', padding: '4px 26px 4px 10px', fontSize: '0.8rem' }}
              >
                {PER_PAGE_OPTIONS.map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </label>
          )}
        </div>
      )}

      {/* ── Card Grid ── */}
      {loading ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '80px 0' }}>
          <div className="spinner spinner--lg" />
        </div>
      ) : pageFaculty.length === 0 ? (
        <div className="card" style={{ padding: '60px 24px', textAlign: 'center' }}>
          <i className="fas fa-chalkboard-teacher" style={{ fontSize: '2.5rem', color: '#D1D5DB', display: 'block', marginBottom: 12 }} />
          <div style={{ fontWeight: 600, color: '#374151', marginBottom: 6 }}>No faculty found</div>
          <div style={{ fontSize: '0.875rem', color: '#9CA3AF' }}>
            {hasFilters ? 'Try a different search or clear the filters.' : 'No faculty have been added yet.'}
          </div>
        </div>
      ) : (
        <div className="card" style={{ padding: 0 }}>
          {/* Only the table scrolls sideways — the pager below stays anchored. */}
          <div style={{ overflowX: 'auto' }}>
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: 34 }} aria-label="Expand" />
                <th>Name</th>
                <th>Academic Rank</th>
                <th>Department</th>
                <th>School/Campus</th>
                <th>Email Address</th>
                <th>Highest Degree</th>
                <th>Works</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {pageFaculty.map(f => (
                <FacultyRow key={f.id} faculty={f} researchBase={researchBase} />
              ))}
            </tbody>
          </table>
          </div>

          {totalPages > 1 && (
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              gap: 12, padding: '12px 16px', borderTop: '1px solid #E5E7EB', flexWrap: 'wrap',
            }}>
              <span style={{ fontSize: '0.8rem', color: '#6B7280' }}>
                Page {safePage} of {totalPages}
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={safePage === 1}
                >
                  <i className="fas fa-chevron-left" style={{ marginRight: 6 }} />Previous
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map(n => (
                  <button
                    key={n}
                    type="button"
                    className={`btn btn--sm ${n === safePage ? 'btn--primary' : 'btn--ghost'}`}
                    onClick={() => setPage(n)}
                    aria-current={n === safePage ? 'page' : undefined}
                    style={{ minWidth: 32 }}
                  >
                    {n}
                  </button>
                ))}
                <button
                  type="button"
                  className="btn btn--ghost btn--sm"
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  disabled={safePage === totalPages}
                >
                  Next<i className="fas fa-chevron-right" style={{ marginLeft: 6 }} />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
