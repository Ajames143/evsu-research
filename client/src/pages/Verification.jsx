import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useFetch } from '../hooks/useFetch.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import { verificationsApi } from '../api/verificationsApi';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import Modal from '../components/ui/Modal.jsx';
import FlashMessage from '../components/ui/FlashMessage.jsx';
import Pagination from '../components/ui/Pagination.jsx';
import { SkeletonTable } from '../components/ui/Skeleton.jsx';
import { formatDate, rowNumber } from '../utils/helpers.js';
import LoadError from '../components/ui/LoadError.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';

/**
 * Evidence verification — ORME's queue of faculty-reported outputs.
 *
 * Only a verified record counts in reports, compliance, clearance and
 * certificates. An edit by faculty sends a record back here; the API refuses
 * a verifier who is an author of the record.
 */
const FILTERS = [
  { key: 'all',              label: 'All' },
  { key: 'for_verification', label: 'For Verification' },
  { key: 'returned',         label: 'Returned' },
  { key: 'verified',         label: 'Verified' },
];

/** Per-tab empty state copy */
const EMPTY_STATE = {
  for_verification: { title: 'All caught up!', body: 'Nothing is waiting for verification right now.' },
  returned:         { title: 'No returned records', body: 'No records have been sent back to faculty yet.' },
  verified:         { title: 'No verified records yet', body: 'Verified records will appear here once ORME approves them.' },
  all:              { title: 'No records found', body: 'Try adjusting the type filter or search term.' },
};

const TYPES = [
  { key: '',                   label: 'All record types' },
  { key: 'publication',        label: 'Publications' },
  { key: 'dissemination',      label: 'Presentations & dissemination' },
  { key: 'tech_transfer',      label: 'Technology transfer' },
  { key: 'commercialization',  label: 'Commercialization' },
  { key: 'policy_utilization', label: 'Policy utilization' },
];

const TYPE_LABELS = Object.fromEntries(TYPES.filter(t => t.key).map(t => [t.key, t.label]));

/** How long ago a date was, shown as "3 days ago" etc. */
function timeAgo(dateStr) {
  if (!dateStr) return '—';
  const diff = Math.floor((Date.now() - new Date(dateStr)) / 1000);
  if (diff < 60)           return 'Just now';
  if (diff < 3600)         return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400)        return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 86400 * 7)   return `${Math.floor(diff / 86400)}d ago`;
  return formatDate(dateStr);
}

/** Highlight records waiting more than 3 days */
function waitingUrgency(dateStr) {
  if (!dateStr) return null;
  const days = (Date.now() - new Date(dateStr)) / 86400000;
  if (days > 7)  return { color: '#dc2626', title: 'Waiting more than 7 days' };
  if (days > 3)  return { color: '#d97706', title: 'Waiting more than 3 days' };
  return null;
}

export default function Verification() {
  const { user } = useAuth();
  const isOfficer = user?.role === 'monitoring_viewer';
  const evidenceLink = row => isOfficer ? `/verification/${row.record_type}/${row.id}` : row.link;
  const [searchParams, setSearchParams] = useSearchParams();
  const status = FILTERS.some(filter => filter.key === searchParams.get('status'))
    ? searchParams.get('status') : 'for_verification';
  const setStatus = value => setSearchParams(params => {
    const next = new URLSearchParams(params);
    next.set('status', value);
    return next;
  });
  const type = TYPES.some(option => option.key === searchParams.get('type')) ? searchParams.get('type') : '';
  const setType = value => setSearchParams(params => {
    const next = new URLSearchParams(params);
    if (value) next.set('type', value);
    else next.delete('type');
    return next;
  });
  const [search, setSearch] = useState('');
  const [query, setQuery]   = useState('');
  const [page, setPage]     = useState(1);
  const [flash, setFlash]   = useState(null);

  const { data, loading, error, refetch } = useFetch('/verifications', {
    status, type: type || undefined, search: query || undefined, page,
  });
  const { data: counts, refetch: refetchCounts } = useFetch('/verifications/counts');

  const rows = data?.data || [];
  const meta = data?.meta;

  useEffect(() => { setPage(1); }, [status, type, query]);
  useEffect(() => { document.title = 'Verification | EVSU RMEIMS'; }, []);

  const [target, setTarget]   = useState(null); // { row, action }
  const [remarks, setRemarks] = useState('');
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [saving, setSaving]   = useState(false);

  const open = (row, action) => {
    setTarget({ row, action });
    setRemarks('');
    setReviewConfirmed(false);
  };
  const closeDecision = () => {
    setTarget(null);
    setReviewConfirmed(false);
  };

  const submit = async () => {
    const { row, action } = target;
    if (action === 'return' && !remarks.trim()) return;
    setSaving(true);
    try {
      const { data: res } = await verificationsApi.decide(row.record_type, row.id, {
        action, remarks: remarks.trim() || undefined,
      });
      setFlash({ type: 'success', msg: res.message });
      closeDecision();
      refetch();
      refetchCounts();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to save the decision.' });
    } finally { setSaving(false); }
  };

  // The API refuses these too; hiding the buttons just avoids a pointless 403.
  const isOwn = (row) => user?.instructor_id && row.instructor_id === user.instructor_id;

  const emptyState = EMPTY_STATE[status] ?? EMPTY_STATE.all;
  const showWaitingCol = status === 'for_verification' || status === 'all';

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Verification</h1>
          <p className="content__subtitle">
            Check the evidence behind faculty-reported outputs. Only verified records count in official reports.
          </p>
        </div>
      </div>

      {flash && <FlashMessage type={flash.type} message={flash.msg} onClose={() => setFlash(null)} />}

      {/* Status filter chips with live counts */}
      <div className="filter-chips" style={{ marginBottom: 'var(--space-4)' }}>
        {FILTERS.map(f => (
          <button
            key={f.key}
            className={`filter-chip${status === f.key ? ' filter-chip--active' : ''}`}
            onClick={() => setStatus(f.key)}
          >
            {f.label}
            {counts?.[f.key] > 0 && <span className="filter-chip__count">{counts[f.key]}</span>}
          </button>
        ))}
      </div>

      {/* Type + Search filters */}
      <form
        className="cluster"
        style={{ gap: 'var(--space-3)', marginBottom: 'var(--space-4)' }}
        onSubmit={e => { e.preventDefault(); setQuery(search.trim()); }}
      >
        <select className="form-select" aria-label="Record type" value={type}
                onChange={e => setType(e.target.value)} style={{ maxWidth: '16rem' }}>
          {TYPES.map(t => <option key={t.key} value={t.key}>{t.label}</option>)}
        </select>
        <input className="form-input" placeholder="Search title or faculty…" value={search}
               onChange={e => setSearch(e.target.value)} style={{ maxWidth: '20rem' }} />
        <button type="submit" className="btn btn--ghost"><i className="fas fa-search" /> Search</button>
      </form>

      {loading && <SkeletonTable />}
      {error && <LoadError message={error} onRetry={refetch} />}

      {!loading && !error && (rows.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={status === 'for_verification' ? 'fa-circle-check' : 'fa-inbox'}
            title={emptyState.title}
            body={emptyState.body}
            filtered={!!(type || query)}
            onClearFilters={() => { setType(''); setSearch(''); setQuery(''); }}
          />
        </div>
      ) : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="table-scroll">
            <table className="table" style={{ minWidth: 960 }}>
              <thead>
                <tr>
                  <th className="table__rownum" style={{ paddingLeft: 24 }}>#</th>
                  <th>Record</th>
                  <th>Type</th>
                  <th>Faculty</th>
                  <th title="Publication, event, launch, stage, or record date">Record date</th>
                  {showWaitingCol && (
                    <th title="How long this record has been waiting for verification">Waiting</th>
                  )}
                  <th>Status</th>
                  <th style={{ paddingRight: 24, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const urgency = showWaitingCol ? waitingUrgency(r.updated_at) : null;
                  return (
                    <tr key={`${r.record_type}-${r.id}`}>
                      <td className="table__rownum" style={{ paddingLeft: 24 }}>{rowNumber(i, meta)}</td>

                      {/* Title + previous return remarks */}
                      <td style={{ fontWeight: 600, maxWidth: 320 }}>
                        <Link to={evidenceLink(r)} style={{ color: 'var(--text-primary)' }}>{r.title}</Link>
                        {r.verification_remarks && (
                          <span className="form-hint" style={{ display: 'block' }}>
                            <i className="fas fa-comment-dots" style={{ marginRight: 4, color: '#d97706' }} />
                            {r.verification_remarks}
                          </span>
                        )}
                      </td>

                      <td style={{ fontSize: 'var(--text-sm)' }}>{TYPE_LABELS[r.record_type]}</td>

                      {/* Faculty name + department */}
                      <td style={{ fontSize: 'var(--text-sm)' }}>
                        {r.first_name} {r.last_name}
                        <span style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                          {r.department}
                        </span>
                      </td>

                      {/* Published date (original record date) */}
                      <td style={{ fontSize: 'var(--text-sm)', whiteSpace: 'nowrap' }}>
                        {r.record_date ? formatDate(r.record_date) : '—'}
                      </td>

                      {/* Waiting since (only on queue-relevant tabs) */}
                      {showWaitingCol && (
                        <td style={{ fontSize: 'var(--text-sm)', whiteSpace: 'nowrap' }}>
                          <span
                            style={{ color: urgency?.color ?? 'var(--text-secondary)', fontWeight: urgency ? 600 : 400 }}
                            title={urgency?.title ?? `Submitted ${formatDate(r.updated_at)}`}
                          >
                            {timeAgo(r.updated_at)}
                          </span>
                        </td>
                      )}

                      {/* Verification status + who verified */}
                      <td>
                        <StatusBadge status={r.verification_status} />
                        {r.verified_at && (
                          <span style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                            {formatDate(r.verified_at)}{r.verified_by_name ? ` · ${r.verified_by_name}` : ''}
                          </span>
                        )}
                      </td>

                      {/* Actions — hidden for own records */}
                      <td style={{ paddingRight: 24 }}>
                        <div className="table__actions" style={{ justifyContent: 'flex-end' }}>
                          {isOwn(r) ? (
                            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                              <i className="fas fa-user" style={{ marginRight: 4 }} />Your record
                            </span>
                          ) : (
                            <>
                              {/* Return — only meaningful when not already returned or verified */}
                              {r.verification_status === 'for_verification' && (
                                <>
                                  <Link className="btn btn--ghost btn--sm" to={evidenceLink(r)}
                                        title="Open the source record and review its evidence">
                                    <i className="fas fa-eye" /> Review Evidence
                                  </Link>
                                  <button className="btn btn--ghost btn--sm" onClick={() => open(r, 'return')}
                                          title="Send back to faculty with a correction note">
                                    <i className="fas fa-rotate-left" /> Return
                                  </button>
                                </>
                              )}
                              {/* Only records in the waiting queue are actionable. */}
                              {r.verification_status === 'for_verification' && (
                                <button className="btn btn--success btn--sm" onClick={() => open(r, 'verify')}
                                        title="Confirm this record is supported by evidence">
                                  <i className="fas fa-check" /> Verify
                                </button>
                              )}
                              {r.verification_status === 'returned' && (
                                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                                  <i className="fas fa-clock" style={{ marginRight: 4 }} />Awaiting faculty correction
                                </span>
                              )}
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      <Pagination meta={meta} onPageChange={setPage} />

      {/* Decision modal — verify or return */}
      <Modal
        open={!!target}
        onClose={closeDecision}
        title={target?.action === 'return' ? 'Return for correction' : 'Verify record'}
        footer={<>
          <button className="btn btn--ghost" onClick={closeDecision}>Cancel</button>
          <button
            className={`btn ${target?.action === 'return' ? 'btn--warning' : 'btn--success'}`}
            onClick={submit}
            disabled={saving
              || (target?.action === 'return' && !remarks.trim())
              || (target?.action === 'verify' && !reviewConfirmed)}
          >
            {saving
              ? <><i className="fas fa-spinner fa-spin" /> Saving…</>
              : target?.action === 'return'
                ? <><i className="fas fa-rotate-left" /> Return to faculty</>
                : <><i className="fas fa-check" /> Verify</>}
          </button>
        </>}
      >
        {target && (
          <>
            {/* Record summary */}
            <div style={{
              marginBottom: 'var(--space-4)', padding: 'var(--space-3) var(--space-4)',
              background: 'var(--surface-2)', borderRadius: 'var(--radius-md)',
            }}>
              <div style={{ fontWeight: 600, marginBottom: 2 }}>{target.row.title}</div>
              <div style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
                {TYPE_LABELS[target.row.record_type]}
                {' · '}
                {target.row.first_name} {target.row.last_name}
              </div>
            </div>

            {/* Context callout depending on action */}
            {target.action === 'verify' && (
              <>
                <div className="alert alert--info" style={{ marginBottom: 'var(--space-4)', fontSize: 'var(--text-sm)' }}>
                  <i className="fas fa-circle-info" style={{ marginRight: 6 }} />
                  Once verified, this record counts in reports, compliance, clearance, and certificates.
                </div>
                <div style={{ marginBottom: 'var(--space-4)' }}>
                  <Link
                    to={evidenceLink(target.row)}
                    target={isOfficer ? '_blank' : undefined}
                    rel={isOfficer ? 'noreferrer' : undefined}
                    className="btn btn--ghost btn--sm"
                  >
                    <i className="fas fa-arrow-up-right-from-square" /> {isOfficer ? 'Open supporting evidence' : 'Open source module to review evidence'}
                  </Link>
                </div>
                <label style={{
                  display: 'flex', alignItems: 'flex-start', gap: 'var(--space-2)',
                  marginBottom: 'var(--space-4)', fontSize: 'var(--text-sm)', cursor: 'pointer',
                }}>
                  <input
                    type="checkbox"
                    checked={reviewConfirmed}
                    onChange={e => setReviewConfirmed(e.target.checked)}
                    style={{ marginTop: 3 }}
                  />
                  <span>I reviewed the source record and its available supporting evidence.</span>
                </label>
              </>
            )}
            {target.action === 'return' && (
              <div className="alert alert--warning" style={{ marginBottom: 'var(--space-4)', fontSize: 'var(--text-sm)' }}>
                <i className="fas fa-triangle-exclamation" style={{ marginRight: 6 }} />
                The faculty member will be notified and must correct the record before it can be verified.
              </div>
            )}

            <div className="form-group">
              <label className="form-label">
                Remarks{target.action === 'return' && <span className="required"> *</span>}
              </label>
              <textarea
                className="form-input form-textarea" rows={4} maxLength={500}
                value={remarks}
                onChange={e => setRemarks(e.target.value)}
                placeholder={target.action === 'return'
                  ? 'What should the faculty member correct or attach?'
                  : 'Optional note on the evidence checked'}
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4 }}>
                <span className="form-hint">
                  {target.action === 'return' && !remarks.trim()
                    ? 'Remarks are required when returning a record.'
                    : ''}
                </span>
                <span className="form-hint">{500 - remarks.length} characters remaining</span>
              </div>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
