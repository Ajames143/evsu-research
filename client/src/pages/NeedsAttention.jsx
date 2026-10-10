import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useFetch } from '../hooks/useFetch.js';
import Pagination from '../components/ui/Pagination.jsx';
import { SkeletonTable } from '../components/ui/Skeleton.jsx';
import { rowNumber } from '../utils/helpers.js';
import LoadError from '../components/ui/LoadError.jsx';

/**
 * Needs Attention — ORME's Monitoring Queue.
 *
 * Records that call for follow-up, each with the reason and how long it has
 * waited. The rules and thresholds live in server/domain/monitoringQueue.js;
 * this page only lists what they find. Acting on an item happens on the
 * record itself, which the title links to.
 */
const OWNERS = [
  { key: '',        label: 'All queues' },
  { key: 'orme',    label: 'ORME backlog' },
  { key: 'faculty', label: 'Faculty follow-up' },
];

export default function NeedsAttention() {
  const [reason, setReason] = useState('');
  const [owner, setOwner]   = useState('');
  const [search, setSearch] = useState('');
  const [query, setQuery]   = useState('');
  const [page, setPage]     = useState(1);

  const { data, loading, error, refetch } = useFetch('/monitoring/queue', {
    reason: reason || undefined, owner: owner || undefined, search: query || undefined, page,
  });
  const { data: summary } = useFetch('/monitoring/queue/summary');

  const rows = data?.data || [];
  const meta = data?.meta;
  const reasons = summary?.by_reason || [];

  useEffect(() => { setPage(1); }, [reason, owner, query]);
  useEffect(() => { document.title = 'Needs Attention | EVSU RMEIMS'; }, []);

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Needs Attention</h1>
          <p className="content__subtitle">
            Research records that need follow-up, longest-waiting first.
          </p>
        </div>
      </div>

      <div className="filter-chips" style={{ marginBottom: 'var(--space-4)' }}>
        <button className={`filter-chip${reason === '' ? ' filter-chip--active' : ''}`} onClick={() => setReason('')}>
          All
          {summary?.total > 0 && <span className="filter-chip__count">{summary.total}</span>}
        </button>
        {reasons.filter(r => r.count > 0 || r.reason === reason).map(r => (
          <button
            key={r.reason}
            className={`filter-chip${reason === r.reason ? ' filter-chip--active' : ''}`}
            onClick={() => setReason(r.reason)}
          >
            {r.label}
            {r.count > 0 && <span className="filter-chip__count">{r.count}</span>}
          </button>
        ))}
      </div>

      <form
        className="cluster"
        style={{ gap: 'var(--space-3)', marginBottom: 'var(--space-4)' }}
        onSubmit={e => { e.preventDefault(); setQuery(search.trim()); }}
      >
        <select className="form-select" aria-label="Who acts" value={owner}
                onChange={e => setOwner(e.target.value)} style={{ maxWidth: '14rem' }}>
          {OWNERS.map(o => <option key={o.key} value={o.key}>{o.label}</option>)}
        </select>
        <input className="form-input" placeholder="Search title or faculty…" value={search}
               onChange={e => setSearch(e.target.value)} style={{ maxWidth: '20rem' }} />
        <button type="submit" className="btn btn--ghost"><i className="fas fa-search" /> Search</button>
      </form>

      {loading && <SkeletonTable />}
      {error && <LoadError message={error} onRetry={refetch} />}

      {!loading && !error && (rows.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <i className="fas fa-circle-check empty-state__icon empty-state__icon--success" />
            <h3 className="empty-state__title">Nothing needs attention</h3>
            <p className="empty-state__body">No records match this filter.</p>
          </div>
        </div>
      ) : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="table-scroll">
            <table className="table" style={{ minWidth: 900 }}>
              <thead>
                <tr>
                  <th className="table__rownum" style={{ paddingLeft: 24 }}>#</th>
                  <th>Research</th>
                  <th>Reason</th>
                  <th>Faculty</th>
                  <th style={{ textAlign: 'right' }}>Waiting</th>
                  <th style={{ paddingRight: 24 }}>Who acts</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.key}>
                    <td className="table__rownum" style={{ paddingLeft: 24 }}>{rowNumber(i, meta)}</td>
                    <td style={{ fontWeight: 600, maxWidth: 320 }}>
                      <Link to={r.link} style={{ color: 'var(--text-primary)' }}>{r.title}</Link>
                    </td>
                    <td style={{ fontSize: 'var(--text-sm)', maxWidth: 340 }}>
                      <span style={{ display: 'block', fontWeight: 600 }}>{r.reason_label}</span>
                      <span style={{ color: 'var(--text-muted)' }}>{r.description}</span>
                    </td>
                    <td style={{ fontSize: 'var(--text-sm)' }}>
                      {r.faculty_id ? <Link to={`/faculty/${r.faculty_id}`}>{r.faculty_name}</Link> : r.faculty_name}
                      <span style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{r.department}</span>
                    </td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                      {r.days} day{r.days === 1 ? '' : 's'}
                    </td>
                    <td style={{ paddingRight: 24 }}>
                      <span className={`badge badge--sm ${r.owner === 'orme' ? 'badge--info' : 'badge--warning'}`}>
                        {r.owner === 'orme' ? 'ORME' : 'Faculty'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      <Pagination meta={meta} onPageChange={setPage} />
    </div>
  );
}
