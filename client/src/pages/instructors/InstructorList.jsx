import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import api from '../../api/axios.js';

/* ── helpers ── */
const AVATAR_COLORS = [
  '#8B1218','#7B1FA2','#1565C0','#2E7D32','#D84315',
  '#00838F','#4527A0','#6A1520','#1B5E20','#0D47A1',
];
function avatarColor(str = '') {
  const idx = [...str].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length;
  return AVATAR_COLORS[idx];
}
function getInitials(first, last) {
  return ((first?.[0] || '') + (last?.[0] || '')).toUpperCase() || '??';
}

/* ── Instructor Card ── */
function InstructorCard({ instructor }) {
  const { id, first_name, last_name, academic_rank, department,
          specialization, proposals_count, completed_count } = instructor;

  const name     = [first_name, last_name].filter(Boolean).join(' ') || 'Unknown';
  const initials = getInitials(first_name, last_name);
  const color    = avatarColor(name);

  return (
    <div style={{
      background: '#fff',
      border: '1px solid #E5E7EB',
      borderRadius: 12,
      padding: '20px',
      boxShadow: '0 1px 4px rgba(0,0,0,0.05)',
      display: 'flex',
      flexDirection: 'column',
      transition: 'box-shadow 0.2s, transform 0.2s',
    }}
      onMouseEnter={e => { e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.10)'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
      onMouseLeave={e => { e.currentTarget.style.boxShadow = '0 1px 4px rgba(0,0,0,0.05)'; e.currentTarget.style.transform = ''; }}
    >
      {/* ── Top: Avatar + Name/Rank/Dept ── */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 14, marginBottom: 16 }}>
        {/* Avatar */}
        <div style={{
          width: 48, height: 48, borderRadius: 10,
          background: color, color: '#fff',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontWeight: 700, fontSize: '0.9375rem', flexShrink: 0,
          userSelect: 'none', letterSpacing: 0.5,
        }}>
          {initials}
        </div>

        {/* Info */}
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 700, color: '#111827', fontSize: '0.9375rem', lineHeight: 1.3 }}>
            {name}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#8B1218', fontWeight: 600, marginTop: 2 }}>
            {academic_rank || 'N/A'}
          </div>
          <div style={{ fontSize: '0.75rem', color: '#6B7280', marginTop: 1 }}>
            {department}
          </div>
        </div>
      </div>

      {/* ── Specialization ── */}
      <div style={{ marginBottom: 'auto', paddingBottom: 16 }}>
        <div style={{ fontSize: '0.6875rem', color: '#9CA3AF', fontWeight: 600,
          textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 4 }}>
          Specialization
        </div>
        <div style={{ fontSize: '0.8125rem', color: '#374151', lineHeight: 1.5 }}>
          {specialization || <span style={{ color: '#D1D5DB' }}>—</span>}
        </div>
      </div>

      {/* ── Stats + View Profile ── */}
      <div style={{
        display: 'flex', alignItems: 'center',
        borderTop: '1px solid #F3F4F6',
        paddingTop: 14, marginTop: 14, gap: 0,
      }}>
        {/* Proposals count */}
        <div style={{ flex: 1, textAlign: 'center' }}>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#8B1218', lineHeight: 1 }}>
            {Number(proposals_count) || 0}
          </div>
          <div style={{ fontSize: '0.6875rem', color: '#9CA3AF', marginTop: 2 }}>Proposals</div>
        </div>

        {/* Divider */}
        <div style={{ width: 1, height: 28, background: '#F3F4F6' }} />

        {/* Completed count */}
        <div style={{ flex: 1, textAlign: 'center' }}>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#059669', lineHeight: 1 }}>
            {Number(completed_count) || 0}
          </div>
          <div style={{ fontSize: '0.6875rem', color: '#9CA3AF', marginTop: 2 }}>Completed</div>
        </div>

        {/* Divider */}
        <div style={{ width: 1, height: 28, background: '#F3F4F6' }} />

        {/* View Profile */}
        <div style={{ flex: 1, display: 'flex', justifyContent: 'center' }}>
          <Link
            to={`/instructors/${id}`}
            style={{
              padding: '5px 14px',
              borderRadius: 8,
              border: '1px solid #E5E7EB',
              background: 'transparent',
              color: '#374151',
              fontWeight: 600,
              fontSize: '0.75rem',
              textDecoration: 'none',
              transition: 'all 0.15s',
              display: 'inline-block',
            }}
            onMouseEnter={e => { e.currentTarget.style.borderColor = '#8B1218'; e.currentTarget.style.color = '#8B1218'; }}
            onMouseLeave={e => { e.currentTarget.style.borderColor = '#E5E7EB'; e.currentTarget.style.color = '#374151'; }}
          >
            View Profile
          </Link>
        </div>
      </div>
    </div>
  );
}

/* ── Main Component ── */
export default function InstructorList() {
  const { user } = useAuth();

  const [search,     setSearch]     = useState('');
  const [department, setDepartment] = useState('');
  const [page,       setPage]       = useState(1);

  const [data,       setData]       = useState(null);
  const [depts,      setDepts]      = useState([]);
  const [loading,    setLoading]    = useState(true);
  const [error,      setError]      = useState('');

  // Debounced search
  const [debSearch, setDebSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebSearch(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  // Fetch departments for dropdown
  useEffect(() => {
    api.get('/instructors/meta/departments')
      .then(r => setDepts(r.data))
      .catch(() => {});
  }, []);

  const fetchList = useCallback(() => {
    setLoading(true); setError('');
    const q = new URLSearchParams({ page });
    if (debSearch)  q.set('search',     debSearch);
    if (department) q.set('department', department);

    api.get(`/instructors?${q}`)
      .then(r => setData(r.data))
      .catch(e => setError(e.response?.data?.error || 'Failed to load instructors.'))
      .finally(() => setLoading(false));
  }, [page, debSearch, department]);

  useEffect(() => { fetchList(); }, [fetchList]);
  useEffect(() => { document.title = 'Instructor Profiles — EVSU Research'; }, []);

  const instructors = data?.data || [];
  const meta        = data?.meta || {};
  const canAdd      = user?.role === 'admin';

  return (
    <div style={{ padding: '32px' }}>

      {/* ── Header ── */}
      <div className="content__header">
        <div>
          <h1 className="content__title">Instructor Profiles</h1>
          <p className="content__subtitle">Browse and manage instructor profiles and their research output.</p>
        </div>
        {canAdd && (
          <Link to="/instructors/create" className="btn btn--primary">
            <i className="fas fa-user-plus" /> Add Instructor
          </Link>
        )}
      </div>

      {error && <div className="alert alert--danger" style={{ marginBottom: 20 }}>{error}</div>}

      {/* ── Search + Department Filter ── */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 24, alignItems: 'center' }}>
        {/* Search */}
        <div style={{ flex: 1, position: 'relative' }}>
          <i className="fas fa-search" style={{
            position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)',
            color: '#9CA3AF', fontSize: '0.85rem', pointerEvents: 'none',
          }} />
          <input
            type="text"
            className="form-input"
            placeholder="Search instructors..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
            style={{ paddingLeft: 38 }}
          />
        </div>

        {/* Department dropdown */}
        <div style={{ position: 'relative' }}>
          <select
            className="form-input"
            value={department}
            onChange={e => { setDepartment(e.target.value); setPage(1); }}
            style={{ appearance: 'none', paddingRight: 32, minWidth: 180 }}
          >
            <option value="">All Departments</option>
            {depts.map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
          </select>
          <i className="fas fa-chevron-down" style={{
            position: 'absolute', right: 11, top: '50%', transform: 'translateY(-50%)',
            color: '#9CA3AF', fontSize: '0.7rem', pointerEvents: 'none',
          }} />
        </div>
      </div>

      {/* ── Card Grid ── */}
      {loading ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '80px 0' }}>
          <div className="spinner spinner--lg" />
        </div>
      ) : instructors.length === 0 ? (
        <div className="card" style={{ padding: '60px 24px', textAlign: 'center' }}>
          <i className="fas fa-chalkboard-teacher" style={{ fontSize: '2.5rem', color: '#D1D5DB', display: 'block', marginBottom: 12 }} />
          <div style={{ fontWeight: 600, color: '#374151', marginBottom: 6 }}>No instructors found</div>
          <div style={{ fontSize: '0.875rem', color: '#9CA3AF' }}>
            {search || department ? 'Try a different search or filter.' : 'No instructors have been added yet.'}
          </div>
          {canAdd && (
            <Link to="/instructors/create" className="btn btn--primary" style={{ marginTop: 16, display: 'inline-flex' }}>
              <i className="fas fa-user-plus" /> Add First Instructor
            </Link>
          )}
        </div>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 20,
        }}>
          {instructors.map(instructor => (
            <InstructorCard key={instructor.id} instructor={instructor} />
          ))}
        </div>
      )}

      {/* ── Pagination ── */}
      {!loading && meta.last_page > 1 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 28 }}>
          <button className="btn btn--ghost btn--sm" disabled={meta.page <= 1} onClick={() => setPage(p => p - 1)}>
            <i className="fas fa-chevron-left" />
          </button>
          {Array.from({ length: meta.last_page }, (_, i) => i + 1)
            .filter(n => n === 1 || n === meta.last_page || Math.abs(n - meta.page) <= 1)
            .reduce((acc, n, i, arr) => {
              if (i > 0 && n - arr[i-1] > 1) acc.push('…');
              acc.push(n); return acc;
            }, [])
            .map((n, i) =>
              n === '…'
                ? <span key={`e${i}`} style={{ padding: '4px 8px', color: '#9CA3AF' }}>…</span>
                : <button key={n} className={`btn btn--sm ${n === meta.page ? 'btn--primary' : 'btn--ghost'}`} onClick={() => setPage(n)}>{n}</button>
            )}
          <button className="btn btn--ghost btn--sm" disabled={meta.page >= meta.last_page} onClick={() => setPage(p => p + 1)}>
            <i className="fas fa-chevron-right" />
          </button>
        </div>
      )}
    </div>
  );
}
