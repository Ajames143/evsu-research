import { Fragment, useState } from 'react';
import { useFetch } from '../hooks/useFetch.js';
import Pagination from '../components/ui/Pagination.jsx';
import { SkeletonTable } from '../components/ui/Skeleton.jsx';
import { timeAgo, rowNumber } from '../utils/helpers.js';
import { ROLE_LABELS } from '../utils/constants.js';
import LoadError from '../components/ui/LoadError.jsx';

/**
 * Audit log viewer (admin only).
 *
 * Every create/update/delete/status-change has been recorded in `audit_log`
 * for a long time, but there was no way to read it — no endpoint, no screen,
 * no export. A compliance trail nobody can consult is not a compliance trail.
 */

const ACTION_STYLE = {
  create:           { bg: 'var(--color-success-light)', color: 'var(--color-success)' },
  update:           { bg: 'var(--color-info-light)',    color: 'var(--color-info)'    },
  delete:           { bg: 'var(--color-danger-light)',  color: 'var(--color-danger)'  },
  status_change:    { bg: 'var(--color-warning-light)', color: 'var(--color-warning)' },
  review_decision:  { bg: 'var(--color-accent-light)',  color: 'var(--color-accent)'  },
  start_review:     { bg: 'var(--color-warning-light)', color: 'var(--color-warning)' },
  submit:           { bg: 'var(--color-primary-light)', color: 'var(--color-primary)' },
  password_change:  { bg: 'var(--color-danger-light)',  color: 'var(--color-danger)'  },
  toggle_active:    { bg: 'var(--color-warning-light)', color: 'var(--color-warning)' },
};

const humanize = (s) => (s || '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

/** Renders a stored JSON blob as readable key/value lines. */
function ValueList({ json }) {
  if (!json) return <span className="text-muted">—</span>;
  let parsed;
  try { parsed = typeof json === 'string' ? JSON.parse(json) : json; }
  catch { return <span className="text-muted">unparseable</span>; }
  if (!parsed || typeof parsed !== 'object') return <span>{String(parsed)}</span>;

  const entries = Object.entries(parsed);
  if (entries.length === 0) return <span className="text-muted">—</span>;

  return (
    <div className="audit-values">
      {entries.map(([k, v]) => (
        <div key={k} className="audit-values__row">
          <span className="audit-values__key">{k}</span>
          <span>
            {v === null || v === '' ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v)}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function AuditLog() {
  const [page, setPage]     = useState(1);
  const [entity, setEntity] = useState('');
  const [action, setAction] = useState('');
  const [from, setFrom]     = useState('');
  const [to, setTo]         = useState('');
  const [expanded, setExpanded] = useState(null);

  const params = new URLSearchParams({ page: String(page), per_page: '50' });
  if (entity) params.set('entity', entity);
  if (action) params.set('action', action);
  if (from)   params.set('from', from);
  if (to)     params.set('to', to);

  const { data, loading, error, refetch } = useFetch(`/audit?${params.toString()}`);
  const rows    = data?.data || [];
  const meta    = data?.meta;
  const filters = data?.filters || { entities: [], actions: [] };

  const onFilter = (setter) => (e) => { setter(e.target.value); setPage(1); };

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Audit Log</h1>
          <p className="content__subtitle">
            {meta ? `${meta.total.toLocaleString()} recorded action${meta.total === 1 ? '' : 's'}` : 'System activity trail'}
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="card" style={{ marginBottom: 'var(--space-4)' }}>
        <div className="filter-row">
          <label className="filter-row__field">
            <span className="form-label">Entity</span>
            <select className="form-input" value={entity} onChange={onFilter(setEntity)}>
              <option value="">All entities</option>
              {filters.entities.map(v => <option key={v} value={v}>{humanize(v)}</option>)}
            </select>
          </label>

          <label className="filter-row__field">
            <span className="form-label">Action</span>
            <select className="form-input" value={action} onChange={onFilter(setAction)}>
              <option value="">All actions</option>
              {filters.actions.map(v => <option key={v} value={v}>{humanize(v)}</option>)}
            </select>
          </label>

          <label className="filter-row__field">
            <span className="form-label">From</span>
            <input type="date" className="form-input" value={from} onChange={onFilter(setFrom)} />
          </label>

          <label className="filter-row__field">
            <span className="form-label">To</span>
            <input type="date" className="form-input" value={to} onChange={onFilter(setTo)} />
          </label>

          {(entity || action || from || to) && (
            <button
              className="btn btn--ghost btn--sm"
              onClick={() => { setEntity(''); setAction(''); setFrom(''); setTo(''); setPage(1); }}
            >
              <i className="fas fa-times" /> Clear
            </button>
          )}
        </div>
      </div>

      {loading && <SkeletonTable rows={8} />}
      {error && <LoadError message={error} onRetry={refetch} />}

      {!loading && !error && (
        rows.length === 0 ? (
          <div className="card">
            <div className="empty-state">
              <i className="fas fa-clipboard-list empty-state__icon" />
              <h3 className="empty-state__title">No matching activity</h3>
              <p className="empty-state__body">Nothing was recorded for these filters.</p>
            </div>
          </div>
        ) : (
          <>
            <div className="card table-scroll" style={{ padding: 0, position: 'relative' }} tabIndex={0} role="region" aria-label="Audit log entries">
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: '3rem' }}>#</th>
                    <th>When</th>
                    <th>Who</th>
                    <th>Action</th>
                    <th>Entity</th>
                    <th>IP</th>
                    <th style={{ width: '3rem' }}><span className="sr-only">Details</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const style = ACTION_STYLE[r.action] || { bg: 'var(--color-secondary-light)', color: 'var(--color-secondary-vivid)' };
                    const isOpen = expanded === r.id;
                    return (
                      <Fragment key={r.id}>
                        <tr>
                          <td>{rowNumber(i, meta)}</td>
                          <td title={new Date(r.created_at).toLocaleString()}>{timeAgo(r.created_at)}</td>
                          <td>
                            {r.user_name || r.user_email || <span className="text-muted">system</span>}
                            {r.user_role && <div className="text-muted" style={{ fontSize: 'var(--text-xs)' }}>{ROLE_LABELS[r.user_role] || humanize(r.user_role)}</div>}
                          </td>
                          <td>
                            <span className="badge" style={{ background: style.bg, color: style.color }}>
                              {humanize(r.action)}
                            </span>
                          </td>
                          <td>
                            {humanize(r.entity)}
                            {r.entity_id != null && <span className="text-muted"> #{r.entity_id}</span>}
                          </td>
                          <td className="text-muted">{r.ip_address || '—'}</td>
                          <td>
                            <button
                              type="button"
                              className="btn btn--ghost btn--sm"
                              onClick={() => setExpanded(isOpen ? null : r.id)}
                              aria-expanded={isOpen}
                              aria-controls={isOpen ? `audit-detail-${r.id}` : undefined}
                              aria-label={isOpen ? 'Hide changed values' : 'Show changed values'}
                            >
                              <i className={`fas fa-chevron-${isOpen ? 'up' : 'down'}`} />
                            </button>
                          </td>
                        </tr>
                        {isOpen && (
                          <tr id={`audit-detail-${r.id}`}>
                            <td colSpan={7}>
                              <div className="audit-detail">
                                <div>
                                  <h4 className="audit-detail__title">Before</h4>
                                  <ValueList json={r.old_values} />
                                </div>
                                <div>
                                  <h4 className="audit-detail__title">After</h4>
                                  <ValueList json={r.new_values} />
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {meta && meta.last_page > 1 && (
              <Pagination meta={meta} onPageChange={setPage} />
            )}
          </>
        )
      )}
    </div>
  );
}
