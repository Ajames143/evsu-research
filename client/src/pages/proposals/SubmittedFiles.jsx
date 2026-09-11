import { useState, useEffect, useCallback } from 'react';
import { useParams, Link, Navigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import { getInitials, avatarColor, timeAgo, rowNumber } from '../../utils/helpers.js';
import { QUARTERS } from '../../utils/constants.js';
import DateRangeFilter from '../../components/ui/DateRangeFilter.jsx';
import { proposalsApi } from '../../api/proposalsApi';

const currentYear = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: 5 }, (_, i) => currentYear - i);

// Every filter dropdown on this page wears the same chevron.
const SELECT_STYLE = { paddingRight: 36, appearance: 'none', cursor: 'pointer' };
const CHEVRON_STYLE = {
  position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)',
  color: 'var(--text-muted)', fontSize: '0.7rem', pointerEvents: 'none',
};

function FilterSelect({ value, onChange, minWidth, allLabel, options }) {
  return (
    <div style={{ position: 'relative' }}>
      <select className="form-input" value={value} onChange={onChange} style={{ ...SELECT_STYLE, minWidth }}>
        <option value="">{allLabel}</option>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <i className="fas fa-chevron-down" style={CHEVRON_STYLE} />
    </div>
  );
}

const TYPE_META = {
  proposal: { title: 'Proposals', icon: 'fa-file-lines' },
  complete_paper: { title: 'Complete Papers', icon: 'fa-file-circle-check' },
};

function formatFileSize(bytes) {
  if (!bytes) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/* One row: the submitted file's profile cell + proposal/file cells.
   `isManager` toggles the Researcher/Department cells — a faculty user's
   list is already scoped to just their own files, so repeating their own
   name and department on every row would be noise. */
function FileRow({ row, index, meta, isManager }) {
  const name = [row.first_name, row.middle_name, row.last_name].filter(Boolean).join(' ');
  const initials = getInitials(row.first_name, row.last_name);
  const bgColor = avatarColor(row.first_name + row.last_name);

  return (
    <tr>
      <td className="table__rownum" style={{ paddingLeft: 'var(--space-6)' }}>{rowNumber(index, meta)}</td>

      {/* Researcher — full profile summary (managers only) */}
      {isManager && (
        <td style={{ paddingTop: 'var(--space-4)', paddingBottom: 'var(--space-4)' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <Link to={`/faculty/${row.faculty_id}`} style={{ flexShrink: 0 }}>
              {row.photo ? (
                <img
                  src={`/uploads/photos/${row.photo}`}
                  alt={name}
                  style={{ width: 40, height: 40, borderRadius: '50%', objectFit: 'cover' }}
                />
              ) : (
                <div style={{
                  width: 40, height: 40, borderRadius: '50%', background: bgColor, color: '#fff',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: '0.75rem',
                }}>
                  {initials}
                </div>
              )}
            </Link>
            <div style={{ minWidth: 0 }}>
              <Link to={`/faculty/${row.faculty_id}`} style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--text-primary)', textDecoration: 'none', display: 'block' }}>
                {name}
              </Link>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{row.academic_rank || 'Faculty'}</div>
              {row.email && <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>{row.email}</div>}
            </div>
          </div>
        </td>
      )}

      {/* Department / College / Campus (managers only) */}
      {isManager && (
        <td style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>
          <div>{row.department}</div>
          {row.college && <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{row.college}</div>}
          {row.campus && <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{row.campus}</div>}
        </td>
      )}

      {/* Proposal title + stage */}
      <td style={{ minWidth: 220 }}>
        <Link to={`/research/${row.proposal_id}`} style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.875rem', display: 'block' }}>
          {row.title?.length > 50 ? row.title.substring(0, 50) + '…' : row.title}
        </Link>
        {isManager && (
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            {row.cycle_year && row.quarter ? `${row.cycle_year} · Q${row.quarter}` : '—'}
          </span>
        )}
      </td>

      {/* Cycle Year / Quarter / Co-Author — faculty view only, since a
          manager already sees the year/quarter folded into the title cell. */}
      {!isManager && (
        <>
          <td style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>{row.cycle_year || '—'}</td>
          <td style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>{row.quarter ? `Q${row.quarter}` : '—'}</td>
          <td style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>{row.co_authors || '—'}</td>
        </>
      )}

      <td><StatusBadge status={row.stage} /></td>

      {/* File */}
      <td style={{ minWidth: 220 }}>
        <a
          href={`/${row.file_path}`}
          target="_blank"
          rel="noreferrer"
          style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-primary)', textDecoration: 'none' }}
          title={row.file_name}
        >
          <i className="fas fa-file-pdf" style={{ color: 'var(--color-danger)' }} />
          <span style={{ fontSize: '0.8125rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 200 }}>
            {row.file_name}
          </span>
          <i className="fas fa-download" style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }} />
        </a>
        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{formatFileSize(row.file_size)}</span>
      </td>

      {/* Submitted */}
      <td style={{ color: 'var(--text-secondary)', fontSize: '0.8125rem', whiteSpace: 'nowrap' }}>
        {timeAgo(row.uploaded_at)}
      </td>
    </tr>
  );
}

// `type` comes from the /research/files/:type route, or straight from a prop
// when the Research hub renders this view inside its own dropdown.
export default function SubmittedFiles({ type: typeProp }) {
  const { type: typeParam } = useParams();
  const type = typeProp || typeParam;
  const { user } = useAuth();
  const meta = TYPE_META[type];

  const [search, setSearch] = useState('');
  const [department, setDepartment] = useState('');
  const [college, setCollege] = useState('');
  const [cycleYear, setCycleYear] = useState('');
  const [quarter, setQuarter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 350);
    return () => clearTimeout(t);
  }, [search]);

  const fetchDocs = useCallback(() => {
    if (!meta) return;
    setLoading(true); setError('');
    const params = new URLSearchParams({ type, page });
    if (debouncedSearch) params.set('search', debouncedSearch);
    if (department) params.set('department', department);
    if (college) params.set('college', college);
    if (cycleYear) params.set('cycle_year', cycleYear);
    if (quarter) params.set('quarter', quarter);
    if (dateFrom) params.set('date_from', dateFrom);
    if (dateTo) params.set('date_to', dateTo);
    proposalsApi.documents(Object.fromEntries(params))
      .then(r => setData(r.data))
      .catch(e => setError(e.response?.data?.error || 'Failed to load submitted files.'))
      .finally(() => setLoading(false));
  }, [type, meta, page, debouncedSearch, department, college, cycleYear, quarter, dateFrom, dateTo]);

  useEffect(() => { fetchDocs(); }, [fetchDocs]);
  useEffect(() => { document.title = `${meta?.title || 'Submitted Files'} | EVSU RMEIMS`; }, [meta]);
  useEffect(() => { setPage(1); }, [type]);

  const isManager = ['admin', 'coordinator'].includes(user?.role);

  if (!meta) return <Navigate to="/research/call" replace />;
  if (!['admin', 'coordinator', 'faculty'].includes(user?.role)) return <Navigate to="/403" replace />;

  const rows = data?.data || [];
  const pagMeta = data?.meta || {};
  const departments = data?.departments || [];
  const colleges = data?.colleges || [];

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title"><i className={`fas ${meta.icon}`} style={{ marginRight: 10, color: 'var(--color-primary)' }} />{meta.title}</h1>
          <p className="content__subtitle">
            {isManager
              ? `Every submitted ${type === 'proposal' ? 'proposal' : 'complete paper'} file, with the submitter's profile.`
              : `Your submitted ${type === 'proposal' ? 'proposal' : 'complete paper'} files.`}
          </p>
        </div>
      </div>

      <div className="cluster" style={{ marginBottom: 'var(--space-4)' }}>
        <div className="cluster__grow" style={{ flexBasis: '16rem', position: 'relative' }}>
          <i className="fas fa-search" style={{
            position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)',
            color: 'var(--text-muted)', fontSize: '0.85rem', pointerEvents: 'none',
          }} />
          <input
            type="text"
            className="form-input"
            placeholder={isManager ? 'Search by researcher or title...' : 'Search by title...'}
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
            style={{ paddingLeft: 38 }}
          />
        </div>
        {/* Cycle year + quarter — the call this file was filed against.
            Useful to everyone: a faculty list spans cycles too. */}
        <FilterSelect
          value={cycleYear}
          onChange={e => { setCycleYear(e.target.value); setPage(1); }}
          minWidth={110}
          allLabel="All Years"
          options={YEAR_OPTIONS.map(y => ({ value: y, label: y }))}
        />
        <FilterSelect
          value={quarter}
          onChange={e => { setQuarter(e.target.value); setPage(1); }}
          minWidth={150}
          allLabel="All Quarters"
          options={Object.entries(QUARTERS).map(([q, label]) => ({ value: q, label }))}
        />

        {/* School and department — a faculty list is already scoped to one
            person, so narrowing it by unit would never change the result. */}
        {isManager && (
          <>
            <FilterSelect
              value={college}
              onChange={e => { setCollege(e.target.value); setPage(1); }}
              minWidth={180}
              allLabel="All Schools"
              options={colleges.map(c => ({ value: c, label: c }))}
            />
            <FilterSelect
              value={department}
              onChange={e => { setDepartment(e.target.value); setPage(1); }}
              minWidth={180}
              allLabel="All Departments"
              options={departments.map(d => ({ value: d, label: d }))}
            />
          </>
        )}

        {/* Upload date range — narrower than a whole quarter when needed,
            and last in the same row as the dropdowns. */}
        <DateRangeFilter
          from={dateFrom}
          to={dateTo}
          onFromChange={v => { setDateFrom(v); setPage(1); }}
          onToChange={v => { setDateTo(v); setPage(1); }}
          label="Submitted"
        />
      </div>

      {error && <div className="alert alert--danger" style={{ marginBottom: 'var(--space-4)' }}>{error}</div>}

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-scroll">
          <table className="table" style={{ minWidth: isManager ? 960 : 940 }}>
            <thead>
              <tr>
                <th className="table__rownum" style={{ paddingLeft: 'var(--space-6)' }}>#</th>
                {isManager && <th style={{ minWidth: 200 }}>Researcher</th>}
                {isManager && <th style={{ minWidth: 160 }}>Department</th>}
                <th style={{ minWidth: 220 }}>{type === 'proposal' ? 'Proposal' : 'Complete Paper'}</th>
                {!isManager && <th style={{ minWidth: 100 }}>Cycle Year</th>}
                {!isManager && <th style={{ minWidth: 90 }}>Quarter</th>}
                {!isManager && <th style={{ minWidth: 160 }}>Co-Author</th>}
                <th style={{ minWidth: 130 }}>Stage</th>
                <th style={{ minWidth: 220 }}>File</th>
                <th style={{ minWidth: 110 }}>Submitted</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={isManager ? 7 : 8} style={{ padding: 'var(--space-12)', textAlign: 'center' }}>
                    <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={isManager ? 7 : 8} style={{ padding: 'var(--space-12)', textAlign: 'center', color: 'var(--text-muted)' }}>
                    <i className="fas fa-inbox" style={{ fontSize: '2.5rem', display: 'block', marginBottom: 12, opacity: 0.3 }} />
                    <div style={{ fontWeight: 600 }}>No {type === 'proposal' ? 'proposal' : 'complete paper'} files submitted yet</div>
                  </td>
                </tr>
              ) : rows.map((row, i) => (
                <FileRow key={row.document_id} row={row} index={i} meta={pagMeta} isManager={isManager} />
              ))}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {!loading && pagMeta.last_page > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: 'var(--space-4) var(--space-6)', borderTop: '1px solid var(--border-color)' }}>
            <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
              Showing {((pagMeta.page - 1) * pagMeta.per_page) + 1}–{Math.min(pagMeta.page * pagMeta.per_page, pagMeta.total)} of {pagMeta.total}
            </span>
            <div style={{ display: 'flex', gap: 4 }}>
              <button className="btn btn--ghost btn--sm" disabled={pagMeta.page <= 1} onClick={() => setPage(p => p - 1)}>
                <i className="fas fa-chevron-left" />
              </button>
              <button className="btn btn--ghost btn--sm" disabled={pagMeta.page >= pagMeta.last_page} onClick={() => setPage(p => p + 1)}>
                <i className="fas fa-chevron-right" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
