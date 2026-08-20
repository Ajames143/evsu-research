import { useState, useEffect, useCallback } from 'react';
import api from '../../api/axios.js';
import { rowNumber } from '../../utils/helpers.js';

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

/* ── Faculty Card ── */
function FacultyCard({ faculty, number }) {
  const fullName = [faculty.first_name, faculty.last_name].filter(Boolean).join(' ');
  const initials = getInitials(fullName);
  const color = avatarColor(fullName);
  const isActive = Boolean(faculty.is_active);

  return (
    <div style={{
      background: '#fff',
      border: '1px solid #E5E7EB',
      borderRadius: 12,
      padding: '18px 20px',
      boxShadow: '0 1px 4px rgba(0,0,0,0.05)',
      display: 'flex',
      alignItems: 'center',
      gap: 14,
      position: 'relative',
      transition: 'box-shadow 0.2s, transform 0.2s',
    }}
      onMouseEnter={e => { e.currentTarget.style.boxShadow = '0 4px 16px rgba(0,0,0,0.10)'; e.currentTarget.style.transform = 'translateY(-2px)'; }}
      onMouseLeave={e => { e.currentTarget.style.boxShadow = '0 1px 4px rgba(0,0,0,0.05)'; e.currentTarget.style.transform = ''; }}
    >
      <div style={{
        width: 44, height: 44, borderRadius: 10,
        background: color, color: '#fff',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontWeight: 700, fontSize: '0.875rem', flexShrink: 0,
        userSelect: 'none', letterSpacing: 0.5,
      }}>
        {initials}
      </div>
      {/* Sequential display number — not the database id */}
      <div style={{
        position: 'absolute', top: 8, right: 12,
        fontSize: '0.7rem', fontWeight: 600, color: '#9CA3AF',
        fontVariantNumeric: 'tabular-nums',
      }}>
        {number}
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 700, color: '#111827', fontSize: '0.9375rem', lineHeight: 1.3 }}>
          {fullName}
        </div>
        {faculty.academic_rank && (
          <div style={{ fontSize: '0.78rem', color: '#6B7280', marginTop: 2 }}>
            {faculty.academic_rank}
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 5, flexWrap: 'wrap' }}>
          {faculty.department && (
            <span style={{
              background: '#F3F4F6', borderRadius: 6,
              padding: '2px 8px', fontSize: '0.72rem',
              color: '#374151', fontWeight: 600,
            }}>
              {faculty.department}
            </span>
          )}
          <StatusPill active={isActive} />
        </div>
      </div>
    </div>
  );
}

/* ── Main Component ── */
export default function FacultyList() {
  const [search, setSearch] = useState('');
  const [facultyList, setFacultyList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Server-side search — fires on every search change (debounced below)
  const fetchFaculty = useCallback((q) => {
    setLoading(true);
    setError('');
    const params = { per_page: 200 };
    if (q) params.search = q;
    api.get('/faculty', { params })
      .then(r => setFacultyList(r.data.data ?? []))
      .catch(e => setError(e.response?.data?.error || 'Failed to load faculty.'))
      .finally(() => setLoading(false));
  }, []);

  // Initial load
  useEffect(() => {
    document.title = 'Faculty Lists | EVSU RMEIMS';
    fetchFaculty('');
  }, [fetchFaculty]);

  // Debounce search input (300 ms)
  useEffect(() => {
    const timer = setTimeout(() => fetchFaculty(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search, fetchFaculty]);

  return (
    <div style={{ padding: '32px' }}>

      {/* ── Header ── */}
      <div className="content__header">
        <div>
          <h1 className="content__title">Faculty Lists</h1>
          <p className="content__subtitle">Roster of EVSU faculty eligible to present R&amp;D proposals and in-house papers.</p>
        </div>
      </div>

      {error && <div className="alert alert--danger" style={{ marginBottom: 20 }}>{error}</div>}

      {/* ── Search ── */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 24, alignItems: 'center' }}>
        <div style={{ flex: 1, position: 'relative', maxWidth: 420 }}>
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
      </div>

      {/* ── Card Grid ── */}
      {loading ? (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '80px 0' }}>
          <div className="spinner spinner--lg" />
        </div>
      ) : facultyList.length === 0 ? (
        <div className="card" style={{ padding: '60px 24px', textAlign: 'center' }}>
          <i className="fas fa-chalkboard-teacher" style={{ fontSize: '2.5rem', color: '#D1D5DB', display: 'block', marginBottom: 12 }} />
          <div style={{ fontWeight: 600, color: '#374151', marginBottom: 6 }}>No faculty found</div>
          <div style={{ fontSize: '0.875rem', color: '#9CA3AF' }}>
            {search ? 'Try a different search.' : 'No faculty have been added yet.'}
          </div>
        </div>
      ) : (
        <div className="grid-auto" style={{ '--grid-min': '19rem', gap: 16 }}>
          {facultyList.map((f, i) => (
            <FacultyCard key={f.id} faculty={f} number={rowNumber(i)} />
          ))}
        </div>
      )}
    </div>
  );
}
