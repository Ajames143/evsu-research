import { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import { getInitials, timeAgo, formatBudget, avatarColor } from '../../utils/helpers.js';
import api from '../../api/axios.js';

const FILTER_CHIPS = [
  { key: '', label: 'All' },
  { key: 'draft', label: 'Draft' },
  { key: 'pending_review', label: 'Pending Review' },
  { key: 'under_review', label: 'Under Review' },
  { key: 'approved', label: 'Approved' },
  { key: 'revision', label: 'Revision' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'ongoing', label: 'Ongoing' },
  { key: 'completed', label: 'Completed' },
];


/* ── Progress Bar ── */
function ProgressBar({ value }) {
  const pct = Number(value) || 0;
  if (pct === 0) return <span style={{ color: 'var(--text-muted)' }}>—</span>;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
      <div className="progress-bar" style={{ flex: 1, height: 4, minWidth: 60 }}>
        <div className="progress-bar__fill" style={{ width: `${pct}%` }} />
      </div>
      <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600, whiteSpace: 'nowrap' }}>{pct}%</span>
    </div>
  );
}

/* ── Main Component ── */
export default function ProposalList() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [department, setDepartment] = useState('');
  const [page, setPage] = useState(1);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Debounced search
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  const fetchProposals = useCallback(() => {
    setLoading(true); setError('');
    const params = new URLSearchParams({ page });
    if (status) params.set('status', status);
    if (debouncedSearch) params.set('search', debouncedSearch);
    if (department) params.set('department', department);

    api.get(`/proposals?${params}`)
      .then(r => setData(r.data))
      .catch(e => setError(e.response?.data?.error || 'Failed to load proposals.'))
      .finally(() => setLoading(false));
  }, [page, status, debouncedSearch, department]);

  useEffect(() => { fetchProposals(); }, [fetchProposals]);
  useEffect(() => { document.title = 'Research Proposals | EVSU RMEIMS'; }, []);

  const proposals = data?.data || [];
  const meta = data?.meta || {};
  const statusCounts = data?.status_counts || [];
  const departments = data?.departments || [];

  // Build chip counts
  const totalCount = statusCounts.reduce((s, r) => s + Number(r.cnt), 0);
  const countOf = (key) => {
    if (!key) return totalCount;
    // "pending_review" chip maps to DB status "submitted"
    const dbKey = key === 'pending_review' ? 'submitted' : key;
    return Number(statusCounts.find(r => r.status === dbKey)?.cnt) || 0;
  };


  const canCreate = ['admin', 'coordinator', 'instructor'].includes(user?.role);

  const handleChip = (key) => { setStatus(key); setPage(1); };
  const handleDept = (e) => { setDepartment(e.target.value); setPage(1); };
  const handleStatusFilter = (e) => { setStatus(e.target.value); setPage(1); };

  return (
    <div className="content animate-in">

      {/* ── Page Header ── */}
      <div className="content__header">
        <div>
          <h1 className="content__title">Research Proposals</h1>
          <p className="content__subtitle">Browse and manage all research proposals in the system.</p>
        </div>
        {canCreate && (
          <div className="content__actions">
            <Link to="/proposals/create" className="btn btn--primary">
              <i className="fas fa-plus" /> New Proposal
            </Link>
          </div>
        )}
      </div>

      {/* ── Search + Dropdowns ── */}
      <div style={{ display: 'flex', gap: 'var(--space-3)', marginBottom: 'var(--space-4)', flexWrap: 'wrap' }}>
        {/* Search */}
        <div style={{ flex: 1, minWidth: 260, position: 'relative' }}>
          <i className="fas fa-search" style={{
            position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)',
            color: 'var(--text-muted)', fontSize: '0.85rem', pointerEvents: 'none'
          }} />
          <input
            type="text"
            className="form-input"
            placeholder="Search proposals..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
            style={{ paddingLeft: 38 }}
          />
        </div>

        {/* Status dropdown */}
        <div style={{ position: 'relative' }}>
          <select
            className="form-input"
            value={status}
            onChange={handleStatusFilter}
            style={{ paddingRight: 36, minWidth: 160, appearance: 'none', cursor: 'pointer' }}
          >
            <option value="">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="submitted">Submitted</option>
            <option value="under_review">Under Review</option>
            <option value="approved">Approved</option>
            <option value="revision">Revision</option>
            <option value="rejected">Rejected</option>
            <option value="ongoing">Ongoing</option>
            <option value="completed">Completed</option>
          </select>
          <i className="fas fa-chevron-down" style={{
            position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
            color: 'var(--text-muted)', fontSize: '0.7rem', pointerEvents: 'none'
          }} />
        </div>

        {/* Department dropdown */}
        <div style={{ position: 'relative' }}>
          <select
            className="form-input"
            value={department}
            onChange={handleDept}
            style={{ paddingRight: 36, minWidth: 180, appearance: 'none', cursor: 'pointer' }}
          >
            <option value="">All Departments</option>
            {departments.map(d => <option key={d} value={d}>{d}</option>)}
          </select>
          <i className="fas fa-chevron-down" style={{
            position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
            color: 'var(--text-muted)', fontSize: '0.7rem', pointerEvents: 'none'
          }} />
        </div>
      </div>

      {/* ── Filter Chips ── */}
      <div className="filter-chips">
        {FILTER_CHIPS.map(chip => {
          const count = countOf(chip.key);
          const isActive = status === chip.key;
          return (
            <button
              key={chip.key}
              className={`filter-chip${isActive ? ' filter-chip--active' : ''}`}
              onClick={() => handleChip(chip.key)}
            >
              {chip.label}
              <span className="filter-chip__count">{count}</span>
            </button>
          );
        })}
      </div>


      {/* ── Error ── */}
      {error && <div className="alert alert--danger" style={{ marginBottom: 'var(--space-4)' }}>{error}</div>}

      {/* ── Table Card ── */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-scroll">
          <table className="table" style={{ minWidth: 860 }}>
            <thead>
              <tr>
                <th style={{ paddingLeft: 'var(--space-6)', minWidth: 280 }}>Proposal Title</th>
                <th style={{ minWidth: 160 }}>Researcher</th>
                <th style={{ minWidth: 160 }}>Department</th>
                <th style={{ minWidth: 130 }}>Status</th>
                <th style={{ minWidth: 130 }}>Progress</th>
                <th style={{ minWidth: 110 }}>Budget</th>
                <th style={{ minWidth: 90, textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7} style={{ padding: 'var(--space-12)', textAlign: 'center' }}>
                    <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
                  </td>
                </tr>
              ) : proposals.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: 'var(--space-12)', textAlign: 'center', color: 'var(--text-muted)' }}>
                    <i className="fas fa-inbox" style={{ fontSize: '2.5rem', display: 'block', marginBottom: 12, opacity: 0.3 }} />
                    <div style={{ fontWeight: 600, marginBottom: 4 }}>No proposals found</div>
                    <div style={{ fontSize: '0.875rem' }}>
                      {canCreate
                        ? <Link to="/proposals/create" className="btn btn--primary btn--sm" style={{ marginTop: 12 }}><i className="fas fa-plus" /> Create First Proposal</Link>
                        : 'No proposals match the current filters.'}
                    </div>
                  </td>
                </tr>
              ) : proposals.map(p => {
                const name = [p.first_name, p.last_name].filter(Boolean).join(' ');
                const initials = getInitials(p.first_name, p.last_name);
                const bgColor = avatarColor(p.first_name + p.last_name);
                const dateStr = p.submitted_at
                  ? timeAgo(p.submitted_at)
                  : 'Not yet submitted';

                return (
                  <tr key={p.id}>
                    {/* Title + date */}
                    <td style={{ paddingLeft: 'var(--space-6)', paddingTop: 'var(--space-4)', paddingBottom: 'var(--space-4)' }}>
                      <Link
                        to={`/proposals/${p.id}`}
                        style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'block', fontSize: '0.875rem', lineHeight: 1.4 }}
                      >
                        {p.title?.length > 58 ? p.title.substring(0, 58) + '…' : p.title}
                      </Link>
                      <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: 2, display: 'block' }}>
                        {dateStr}
                      </span>
                    </td>

                    {/* Researcher avatar + name */}
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{
                          width: 34, height: 34, borderRadius: '50%',
                          background: bgColor, color: '#fff',
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontWeight: 700, fontSize: '0.6875rem', flexShrink: 0,
                          userSelect: 'none',
                        }}>
                          {initials}
                        </div>
                        <span style={{ fontWeight: 500, fontSize: '0.875rem' }}>{name}</span>
                      </div>
                    </td>

                    {/* Department */}
                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>{p.department}</td>

                    {/* Status */}
                    <td><StatusBadge status={p.status} /></td>

                    {/* Progress bar */}
                    <td style={{ minWidth: 120 }}><ProgressBar value={p.progress_percent} /></td>

                    {/* Budget */}
                    <td style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', whiteSpace: 'nowrap' }}>
                      {formatBudget(p.budget)}
                    </td>

                    {/* Actions */}
                    <td>
                      <div style={{ display: 'flex', gap: 4, justifyContent: 'center' }}>
                        <Link
                          to={`/proposals/${p.id}`}
                          className="btn btn--ghost btn--icon btn--sm"
                          title="View proposal"
                        >
                          <i className="fas fa-eye" />
                        </Link>
                        {(user?.role === 'admin' || user?.role === 'coordinator' ||
                          (user?.role === 'instructor' && p.status === 'draft')) && (
                            <Link
                              to={`/proposals/${p.id}`}
                              className="btn btn--ghost btn--icon btn--sm"
                              title="Edit proposal"
                            >
                              <i className="fas fa-pencil" />
                            </Link>
                          )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {!loading && meta.last_page > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'var(--space-4) var(--space-6)', borderTop: '1px solid var(--border-color)' }}>
            <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
              Showing {((meta.page - 1) * meta.per_page) + 1}–{Math.min(meta.page * meta.per_page, meta.total)} of {meta.total}
            </span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button
                className="btn btn--ghost btn--sm"
                disabled={meta.page <= 1}
                onClick={() => setPage(p => p - 1)}
              ><i className="fas fa-chevron-left" /></button>
              {Array.from({ length: meta.last_page }, (_, i) => i + 1)
                .filter(n => n === 1 || n === meta.last_page || Math.abs(n - meta.page) <= 1)
                .reduce((acc, n, i, arr) => {
                  if (i > 0 && n - arr[i - 1] > 1) acc.push('…');
                  acc.push(n); return acc;
                }, [])
                .map((n, i) =>
                  n === '…' ? <span key={`e${i}`} style={{ padding: '4px 6px', color: 'var(--text-muted)' }}>…</span>
                    : <button key={n} className={`btn btn--sm ${n === meta.page ? 'btn--primary' : 'btn--ghost'}`} onClick={() => setPage(n)}>{n}</button>
                )}
              <button
                className="btn btn--ghost btn--sm"
                disabled={meta.page >= meta.last_page}
                onClick={() => setPage(p => p + 1)}
              ><i className="fas fa-chevron-right" /></button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
