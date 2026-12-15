import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useFetch } from '../hooks/useFetch.js';
import { useLiveRefresh, OUTPUT_ENTITIES } from '../hooks/useLiveRefresh.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import { verificationsApi } from '../api/verificationsApi';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import Modal from '../components/ui/Modal.jsx';
import FlashMessage from '../components/ui/FlashMessage.jsx';
import Pagination, { DEFAULT_TABLE_PAGE_SIZE, TABLE_PAGE_SIZES } from '../components/ui/Pagination.jsx';
import { SkeletonTable } from '../components/ui/Skeleton.jsx';
import { formatDate, rowNumber } from '../utils/helpers.js';
import { saveBlobResponse, todayStamp } from '../utils/download.js';
import LoadError from '../components/ui/LoadError.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import { VerificationEvidenceBody } from './MonitoringRecords.jsx';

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
  const [rowsPerPage, setRowsPerPage] = useState(DEFAULT_TABLE_PAGE_SIZE);
  const [flash, setFlash]   = useState(null);
  const [exporting, setExporting] = useState(false);
  const [verifyAllOpen, setVerifyAllOpen] = useState(false);
  const [verifyAllConfirmed, setVerifyAllConfirmed] = useState(false);
  const [verifyingAll, setVerifyingAll] = useState(false);

  const filters = { status, type: type || undefined, search: query || undefined };
  const { data, loading, error, refetch, refresh } = useFetch('/verifications', { ...filters, page, per_page: rowsPerPage });
  const { data: counts, refetch: refetchCounts, refresh: refreshCounts } = useFetch('/verifications/counts');
  // ORME verifies; the M&E Officer only monitors.
  const canVerify = ['admin', 'staff'].includes(user?.role);
  // What Verify All would act on: the waiting records matching the current type and search.
  const { data: waiting, refetch: refetchWaiting, refresh: refreshWaiting } = useFetch(canVerify ? '/verifications' : null, {
    status: 'for_verification', type: type || undefined, search: query || undefined, per_page: 1,
  });
  const waitingTotal = waiting?.meta?.total ?? 0;

  const rows = data?.data || [];
  const meta = data?.meta;

  useEffect(() => { setPage(1); }, [status, type, query, rowsPerPage]);
  useEffect(() => { document.title = 'Verification | EVSU RMEIMS'; }, []);

  const [target, setTarget]   = useState(null); // { row, action }
  const [remarks, setRemarks] = useState('');
  const [reviewConfirmed, setReviewConfirmed] = useState(false);
  const [saving, setSaving]   = useState(false);

  // Mark as Unverified: admin only, verified records only (the API checks both).
  const canUnverify = user?.role === 'admin';
  const [unverifyRow, setUnverifyRow]     = useState(null);
  const [unverifying, setUnverifying]     = useState(false);
  const [unverifyError, setUnverifyError] = useState(null);

  // Review Evidence: the chosen record's evidence, loaded into a modal.
  const [evidenceRow, setEvidenceRow] = useState(null);
  const {
    data: evidence, loading: evidenceLoading, error: evidenceError, refetch: refetchEvidence, refresh: refreshEvidence,
  } = useFetch(evidenceRow ? `/verifications/${evidenceRow.record_type}/${evidenceRow.id}` : null);

  // Another account verified, returned, edited or added a record: refresh in place.
  // Any output write can put a record back in the queue, so all of them count.
  useLiveRefresh(OUTPUT_ENTITIES, () => {
    refresh?.();
    refreshCounts?.();
    refreshWaiting?.();
    if (evidenceRow) refreshEvidence?.();
  });
  const decideFromEvidence = action => {
    const row = evidenceRow;
    setEvidenceRow(null);
    open(row, action);
  };

  const exportAccomplishments = async () => {
    setExporting(true);
    try {
      const res = await verificationsApi.exportAccomplishments(filters);
      saveBlobResponse(res, `research-accomplishments-${todayStamp()}.xlsx`);
    } catch {
      setFlash({ type: 'danger', msg: 'Could not export research accomplishments. Please try again.' });
    } finally {
      setExporting(false);
    }
  };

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

  const openUnverify = row => {
    setUnverifyError(null);
    setUnverifyRow(row);
  };
  const closeUnverify = () => {
    if (unverifying) return;
    setUnverifyRow(null);
    setUnverifyError(null);
  };

  // No optimistic change: the row stays Verified until the server agrees, then
  // the list and counts refresh in the background (filters and scroll kept).
  const confirmUnverify = async () => {
    const row = unverifyRow;
    setUnverifying(true);
    setUnverifyError(null);
    try {
      const { data: res } = await verificationsApi.unverify(row.record_type, row.id);
      setUnverifyRow(null);
      setFlash({ type: 'success', msg: res.message });
      refetch();
      refetchCounts();
      refetchWaiting();
      if (evidenceRow?.id === row.id && evidenceRow?.record_type === row.record_type) refetchEvidence();
    } catch (err) {
      setUnverifyError(err.response?.data?.error || 'Could not mark the record as unverified. It is still verified.');
    } finally { setUnverifying(false); }
  };

  const openVerifyAll = () => {
    setVerifyAllConfirmed(false);
    setVerifyAllOpen(true);
  };

  const runVerifyAll = async () => {
    setVerifyingAll(true);
    try {
      const { data: res } = await verificationsApi.verifyAll({ type: type || undefined, search: query || undefined });
      const parts = [`Verified ${res.verified} record${res.verified === 1 ? '' : 's'}.`];
      if (res.skipped.length) {
        const shown = res.skipped.slice(0, 3).map(s => `"${s.title}" (${s.reason})`).join('; ');
        const more = res.skipped.length > 3 ? ` and ${res.skipped.length - 3} more` : '';
        parts.push(`Skipped ${res.skipped.length}: ${shown}${more}.`);
      }
      const stillWaiting = res.remaining - res.skipped.length;
      if (stillWaiting > 0) parts.push(`${stillWaiting} still waiting; run Verify All again.`);
      setFlash({ type: res.skipped.length ? 'warning' : 'success', msg: parts.join(' ') });
      setVerifyAllOpen(false);
      refetch();
      refetchCounts();
      refetchWaiting();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to verify the records.' });
    } finally { setVerifyingAll(false); }
  };

  // The API refuses these too; hiding the buttons just avoids a pointless 403.
  // linked_faculty_id: an admin login whose holder's research is on a separate faculty login.
  const ownFacultyIds = [user?.instructor_id, user?.linked_faculty_id].filter(Boolean);
  const isOwn = (row) => ownFacultyIds.includes(row.instructor_id);

  const emptyState = EMPTY_STATE[status] ?? EMPTY_STATE.all;
  const showWaitingCol = status === 'for_verification' || status === 'all';

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">{isOfficer ? 'Accomplishments' : 'Verification'}</h1>
          <p className="content__subtitle">
            {isOfficer
              ? 'Faculty-reported outputs and where they stand in ORME verification. Only verified records count in official reports.'
              : 'Check the evidence behind faculty-reported outputs. Only verified records count in official reports.'}
          </p>
        </div>
        <div className="cluster">
          <button type="button" className="btn btn--secondary" onClick={exportAccomplishments} disabled={exporting}>
            <i className={`fas ${exporting ? 'fa-spinner fa-spin' : 'fa-file-excel'}`} aria-hidden="true" />
            {exporting ? 'Exporting…' : 'Export Excel'}
          </button>
          {canVerify && (
            <button
              type="button"
              className="btn btn--success"
              onClick={openVerifyAll}
              disabled={waitingTotal === 0 || verifyingAll}
              title={waitingTotal === 0 ? 'Nothing is waiting for verification here.' : 'Verify every waiting record that matches the current type and search'}
            >
              <i className="fas fa-check-double" aria-hidden="true" /> Verify All
              {waitingTotal > 0 && <span className="filter-chip__count" style={{ marginLeft: 6 }}>{waitingTotal}</span>}
            </button>
          )}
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
                        {r.record_date ? formatDate(r.record_date) : (r.record_year ?? '—')}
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
                          {canUnverify && r.verification_status === 'verified' && (
                            <button type="button" className="btn btn--ghost btn--sm" onClick={() => openUnverify(r)}
                                    title="Send this record back to the verification queue">
                              <i className="fas fa-rotate-left" /> Mark as Unverified
                            </button>
                          )}
                          {isOfficer ? (
                            // The M&E Officer monitors; ORME verifies.
                            <Link className="btn btn--ghost btn--sm" to={evidenceLink(r)}>
                              <i className="fas fa-eye" /> View evidence
                            </Link>
                          ) : isOwn(r) ? (
                            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                              <i className="fas fa-user" style={{ marginRight: 4 }} />Your record
                            </span>
                          ) : (
                            <>
                              {/* Return — only meaningful when not already returned or verified */}
                              {r.verification_status === 'for_verification' && (
                                <>
                                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEvidenceRow(r)}
                                          title="Review this record's details and supporting evidence">
                                    <i className="fas fa-eye" /> Review Evidence
                                  </button>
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
          {/* Same rule as the Research table: the footer appears past 25 records;
              page buttons follow whenever the rows outgrow the chosen page size
              (so past 100, even at 100 per page). */}
          {meta?.total > DEFAULT_TABLE_PAGE_SIZE && (
            <Pagination
              meta={meta}
              onPageChange={setPage}
              pageSizeOptions={TABLE_PAGE_SIZES}
              onPageSizeChange={setRowsPerPage}
            />
          )}
        </div>
      ))}

      {/* Verify All confirmation */}
      <Modal
        open={verifyAllOpen}
        onClose={() => !verifyingAll && setVerifyAllOpen(false)}
        title="Verify all waiting records"
        footer={<>
          <button className="btn btn--ghost" onClick={() => setVerifyAllOpen(false)} disabled={verifyingAll}>Cancel</button>
          <button className="btn btn--success" onClick={runVerifyAll} disabled={verifyingAll || !verifyAllConfirmed}>
            {verifyingAll
              ? <><i className="fas fa-spinner fa-spin" /> Verifying…</>
              : <><i className="fas fa-check-double" /> Verify {waitingTotal} record{waitingTotal === 1 ? '' : 's'}</>}
          </button>
        </>}
      >
        <p style={{ marginBottom: 'var(--space-3)' }}>
          This verifies <strong>{waitingTotal}</strong> record{waitingTotal === 1 ? '' : 's'} waiting for verification
          {type ? <> of type <strong>{TYPE_LABELS[type]}</strong></> : ' of every type'}
          {query ? <> matching <strong>“{query}”</strong></> : null}.
        </p>
        <div className="alert alert--info" style={{ marginBottom: 'var(--space-4)', fontSize: 'var(--text-sm)' }}>
          <i className="fas fa-circle-info" style={{ marginRight: 6 }} />
          Verified records count in reports, compliance, clearance, and certificates, and each faculty member is notified.
          Records you authored are skipped; someone else in ORME must verify them.
        </div>
        <label style={{ display: 'flex', alignItems: 'flex-start', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={verifyAllConfirmed}
            onChange={e => setVerifyAllConfirmed(e.target.checked)}
            style={{ marginTop: 3 }}
          />
          <span>I reviewed the source records and their supporting evidence.</span>
        </label>
      </Modal>

      {/* Mark as Unverified confirmation */}
      <Modal
        open={!!unverifyRow}
        onClose={closeUnverify}
        title="Mark as unverified?"
        footer={<>
          <button type="button" className="btn btn--ghost" onClick={closeUnverify} disabled={unverifying}>Cancel</button>
          <button type="button" className="btn btn--warning" onClick={confirmUnverify} disabled={unverifying}>
            {unverifying
              ? <><i className="fas fa-spinner fa-spin" /> Saving…</>
              : <><i className="fas fa-rotate-left" /> Mark as Unverified</>}
          </button>
        </>}
      >
        {unverifyRow && (
          <>
            <p style={{ marginBottom: 'var(--space-3)' }}>
              <strong>{unverifyRow.title}</strong>
              <span style={{ display: 'block', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
                {TYPE_LABELS[unverifyRow.record_type]} · {unverifyRow.first_name} {unverifyRow.last_name}
              </span>
            </p>
            <div className="alert alert--warning" style={{ fontSize: 'var(--text-sm)' }}>
              <i className="fas fa-triangle-exclamation" style={{ marginRight: 6 }} />
              The record goes back to For Verification and stops counting in reports, compliance, clearance,
              and certificates until it is verified again. The faculty member will be notified.
            </div>
            {unverifyError && (
              <div className="alert alert--danger" role="alert" style={{ marginTop: 'var(--space-3)', fontSize: 'var(--text-sm)' }}>
                {unverifyError}
              </div>
            )}
          </>
        )}
      </Modal>

      {/* Review Evidence — the selected record's details and documents */}
      <Modal
        open={!!evidenceRow}
        onClose={() => setEvidenceRow(null)}
        size="lg"
        title={evidenceRow ? `Review evidence: ${evidenceRow.title}` : 'Review evidence'}
        footer={<>
          <Link to={evidenceRow ? evidenceRow.link : '/verification'} className="btn btn--ghost" style={{ marginRight: 'auto' }}>
            <i className="fas fa-arrow-up-right-from-square" /> Open source module
          </Link>
          <button type="button" className="btn btn--ghost" onClick={() => setEvidenceRow(null)}>Close</button>
          {evidenceRow?.verification_status === 'for_verification' && <>
            <button type="button" className="btn btn--warning" onClick={() => decideFromEvidence('return')}>
              <i className="fas fa-rotate-left" /> Return
            </button>
            <button type="button" className="btn btn--success" onClick={() => decideFromEvidence('verify')}>
              <i className="fas fa-check" /> Verify
            </button>
          </>}
        </>}
      >
        {evidenceRow && (
          <>
            <div style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)', marginBottom: 'var(--space-4)' }}>
              {TYPE_LABELS[evidenceRow.record_type]}
              {' · '}
              {evidenceRow.first_name} {evidenceRow.last_name}
              {evidenceRow.record_date && <> · {formatDate(evidenceRow.record_date)}</>}
            </div>
            {evidenceError && <LoadError message={evidenceError} onRetry={refetchEvidence} />}
            {evidenceLoading && <p role="status" className="text-muted">Loading supporting evidence…</p>}
            {!evidenceLoading && !evidenceError && evidence && <VerificationEvidenceBody record={evidence} />}
          </>
        )}
      </Modal>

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
