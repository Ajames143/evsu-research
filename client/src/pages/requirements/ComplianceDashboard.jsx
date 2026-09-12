import { useState, useEffect, useCallback } from 'react';
import { researchRequirementsApi } from '../../api/researchRequirementsApi';
import { authApi } from '../../api/authApi';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import FlashMessage from '../../components/ui/FlashMessage.jsx';
import DateRangeFilter from '../../components/ui/DateRangeFilter.jsx';
import { ACADEMIC_RANKS } from '../../utils/constants.js';

const CURRENT_YEAR = new Date().getFullYear();
const YEAR_OPTIONS = Array.from({ length: 6 }, (_, i) => CURRENT_YEAR - i);

/** "actual / required" — dims to muted text when nothing was ever required. */
function RatioCell({ actual, required }) {
  const met = Number(required) === 0 || Number(actual) >= Number(required);
  return (
    <span style={{
      fontWeight: 600,
      color: Number(required) === 0 ? 'var(--text-muted)' : (met ? 'var(--color-success)' : 'var(--color-danger)'),
    }}>
      {actual} / {required}
    </span>
  );
}

/**
 * Admin-only view of every faculty member's actual research output against
 * their rank's threshold.
 *
 * The period is either a cycle year — everything credited to that year, the
 * default — or an explicit date range, which counts only output dated inside
 * it (one semester, say). A range wins over the year select while it is set.
 */
export default function ComplianceDashboard() {
  const [year, setYear] = useState(CURRENT_YEAR);
  // A date range measures output *dated* inside a window — a semester, say —
  // instead of everything credited to a cycle year. Either bound alone is a
  // valid question, and while one is set the year select does not apply.
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [rank, setRank] = useState('');
  const [department, setDepartment] = useState('');
  const [college, setCollege] = useState('');
  const [campus, setCampus] = useState('');
  const [departments, setDepartments] = useState([]);
  // Served by the compliance endpoint from the roster itself — CAMPUS_OPTIONS
  // has drifted from the campus names the faculty records actually use.
  const [campuses, setCampuses] = useState([]);

  const [rows, setRows] = useState([]);
  const [period, setPeriod] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    authApi.departments().then(r => setDepartments(r.data)).catch(() => {});
  }, []);

  // The departments payload already carries each department's college, so the
  // college list is derived from it rather than costing a second request.
  const colleges = [...new Set(departments.map(d => d.college).filter(Boolean))].sort();

  const rangeActive = Boolean(dateFrom || dateTo);

  const prettyDate = (ymd) => (ymd
    ? new Date(`${ymd}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
    : null);

  const from = prettyDate(period?.from || dateFrom);
  const to = prettyDate(period?.to || dateTo);
  const periodLabel = from && to ? `${from} – ${to}` : (from ? `on or after ${from}` : `on or before ${to}`);

  const fetchRows = useCallback(() => {
    setLoading(true);
    setError('');
    const params = dateFrom || dateTo ? {} : { year };
    if (dateFrom) params.date_from = dateFrom;
    if (dateTo) params.date_to = dateTo;
    if (rank) params.rank = rank;
    if (department) params.department = department;
    if (college) params.college = college;
    if (campus) params.campus = campus;

    researchRequirementsApi.complianceDashboard(params)
      .then(r => {
        setRows(r.data.rows || []);
        setCampuses(r.data.campuses || []);
        setPeriod(r.data.period || null);
      })
      .catch(e => setError(e.response?.data?.error || 'Failed to load the compliance dashboard.'))
      .finally(() => setLoading(false));
  }, [year, dateFrom, dateTo, rank, department, college, campus]);

  useEffect(() => { fetchRows(); }, [fetchRows]);
  useEffect(() => { document.title = 'Compliance Dashboard | EVSU RMEIMS'; }, []);

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Compliance Dashboard</h1>
          <p className="content__subtitle">
            Actual research output versus each faculty member's rank threshold, for a cycle year
            or any date range you choose.
          </p>
        </div>
      </div>

      <FlashMessage type="danger" message={error} onClose={() => setError('')} />

      {/* Filters */}
      <div className="cluster" style={{ gap: 12, marginBottom: 20 }}>
        <div className="cluster__grow" style={{ flexBasis: '9rem', maxWidth: '12rem' }}>
          <select
            className="form-input"
            value={year}
            onChange={e => setYear(Number(e.target.value))}
            disabled={rangeActive}
            title={rangeActive ? 'Clear the date range to measure a whole cycle year' : undefined}
            style={{ opacity: rangeActive ? 0.55 : 1 }}
          >
            {YEAR_OPTIONS.map(y => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <DateRangeFilter
          from={dateFrom}
          to={dateTo}
          onFromChange={setDateFrom}
          onToChange={setDateTo}
          label="Output dated"
        />
        <div className="cluster__grow" style={{ flexBasis: '12rem', maxWidth: '18rem' }}>
          <select className="form-input" value={rank} onChange={e => setRank(e.target.value)}>
            <option value="">All Ranks</option>
            {ACADEMIC_RANKS.map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
        <div className="cluster__grow" style={{ flexBasis: '12rem', maxWidth: '18rem' }}>
          <select className="form-input" value={department} onChange={e => setDepartment(e.target.value)}>
            <option value="">All Departments</option>
            {departments.map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
          </select>
        </div>
        <div className="cluster__grow" style={{ flexBasis: '12rem', maxWidth: '18rem' }}>
          <select className="form-input" value={college} onChange={e => setCollege(e.target.value)}>
            <option value="">All Colleges</option>
            {colleges.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="cluster__grow" style={{ flexBasis: '9rem', maxWidth: '14rem' }}>
          <select className="form-input" value={campus} onChange={e => setCampus(e.target.value)}>
            <option value="">All Campuses</option>
            {campuses.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      </div>

      <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', marginBottom: 12 }}>
        <i className="fas fa-calendar-day" style={{ marginRight: 8, color: 'var(--text-muted)' }} />
        {rangeActive ? (
          <>Counting output dated <strong>{periodLabel}</strong>. Thresholds are the rank's full-year requirement.</>
        ) : (
          <>Counting output credited to cycle year <strong>{year}</strong>.</>
        )}
      </p>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="table-scroll">
          <table className="table" style={{ minWidth: 1040 }}>
            <thead>
              <tr>
                <th style={{ paddingLeft: 24 }}>Name</th>
                <th>Rank</th>
                <th>Department</th>
                <th>College</th>
                <th>Campus</th>
                <th>Proposals</th>
                <th>Publications</th>
                <th>Completed Papers</th>
                <th style={{ paddingRight: 24 }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9} style={{ padding: 40, textAlign: 'center' }}>
                    <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
                    <i className="fas fa-clipboard-check" style={{ fontSize: '2rem', display: 'block', marginBottom: 8, opacity: 0.3 }} />
                    No faculty found for the selected filters.
                  </td>
                </tr>
              ) : rows.map(r => (
                <tr key={r.faculty_id}>
                  <td style={{ paddingLeft: 24, fontWeight: 500, color: 'var(--text-primary)' }}>{r.name}</td>
                  <td style={{ color: 'var(--text-secondary)' }}>{r.academic_rank || '—'}</td>
                  <td style={{ color: 'var(--text-secondary)' }}>{r.department || '—'}</td>
                  <td style={{ color: 'var(--text-secondary)' }}>{r.college || '—'}</td>
                  <td style={{ color: 'var(--text-secondary)' }}>{r.campus || '—'}</td>
                  <td><RatioCell actual={r.actual_proposals} required={r.min_proposals} /></td>
                  <td><RatioCell actual={r.actual_publications} required={r.min_publications} /></td>
                  <td><RatioCell actual={r.actual_completed} required={r.min_completed_papers} /></td>
                  <td style={{ paddingRight: 24 }}><StatusBadge status={r.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
