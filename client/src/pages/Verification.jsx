import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useFetch } from '../hooks/useFetch.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import { verificationsApi } from '../api/verificationsApi';
import StatusBadge from '../components/ui/StatusBadge.jsx';
import Modal from '../components/ui/Modal.jsx';
import FlashMessage from '../components/ui/FlashMessage.jsx';
import Pagination from '../components/ui/Pagination.jsx';
import { SkeletonTable } from '../components/ui/Skeleton.jsx';
import { formatDate, rowNumber } from '../utils/helpers.js';

/**
 * Evidence verification — ORME's queue of faculty-reported outputs.
 *
 * Only a verified record counts in reports, compliance, clearance and
 * certificates. An edit by faculty sends a record back here; the API refuses
 * a verifier who is an author of the record.
 */
const FILTERS = [
  { key: 'for_verification', label: 'For Verification' },
  { key: 'returned',         label: 'Returned' },
  { key: 'verified',         label: 'Verified' },
  { key: 'all',              label: 'All' },
];

const TYPES = [
  { key: '',                  label: 'All record types' },
  { key: 'publication',       label: 'Publications' },
  { key: 'dissemination',     label: 'Presentations & dissemination' },
  { key: 'tech_transfer',     label: 'Technology transfer' },
  { key: 'commercialization', label: 'Commercialization' },
  { key: 'policy_utilization', label: 'Policy utilization' },
];

const TYPE_LABELS = Object.fromEntries(TYPES.filter(t => t.key).map(t => [t.key, t.label]));

export default function Verification() {
  const { user } = useAuth();
  const [status, setStatus] = useState('for_verification');
  const [type, setType]     = useState('');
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
  const [saving, setSaving]   = useState(false);

  const open = (row, action) => { setTarget({ row, action }); setRemarks(''); };

  const submit = async () => {
    const { row, action } = target;
    if (action === 'return' && !remarks.trim()) return;
    setSaving(true);
    try {
      const { data: res } = await verificationsApi.decide(row.record_type, row.id, {
        action, remarks: remarks.trim() || undefined,
      });
      setFlash({ type: 'success', msg: res.message });
      setTarget(null);
      refetch();
      refetchCounts();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to save the decision.' });
    } finally { setSaving(false); }
  };

  // The API refuses these too; hiding the buttons just avoids a pointless 403.
  const isOwn = (row) => user?.instructor_id && row.instructor_id === user.instructor_id;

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
      {error && <div className="alert alert--danger">{error}</div>}

      {!loading && !error && (rows.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <i className="fas fa-circle-check empty-state__icon empty-state__icon--success" />
            <h3 className="empty-state__title">Nothing here</h3>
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
                  <th>Record</th>
                  <th>Type</th>
                  <th>Faculty</th>
                  <th>Date</th>
                  <th>Status</th>
                  <th style={{ paddingRight: 24, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`${r.record_type}-${r.id}`}>
                    <td className="table__rownum" style={{ paddingLeft: 24 }}>{rowNumber(i, meta)}</td>
                    <td style={{ fontWeight: 600, maxWidth: 320 }}>
                      <Link to={r.link} style={{ color: 'var(--text-primary)' }}>{r.title}</Link>
                      {r.verification_remarks && (
                        <span className="form-hint" style={{ display: 'block' }}>Remarks: {r.verification_remarks}</span>
                      )}
                    </td>
                    <td style={{ fontSize: 'var(--text-sm)' }}>{TYPE_LABELS[r.record_type]}</td>
                    <td style={{ fontSize: 'var(--text-sm)' }}>
                      {r.first_name} {r.last_name}
                      <span style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{r.department}</span>
                    </td>
                    <td style={{ fontSize: 'var(--text-sm)', whiteSpace: 'nowrap' }}>
                      {r.record_date ? formatDate(r.record_date) : '—'}
                    </td>
                    <td>
                      <StatusBadge status={r.verification_status} />
                      {r.verified_at && (
                        <span style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                          {formatDate(r.verified_at)}{r.verified_by_name ? ` · ${r.verified_by_name}` : ''}
                        </span>
                      )}
                    </td>
                    <td style={{ paddingRight: 24 }}>
                      <div className="table__actions" style={{ justifyContent: 'flex-end' }}>
                        {isOwn(r) ? (
                          <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Your own record</span>
                        ) : (
                          <>
                            {r.verification_status !== 'returned' && (
                              <button className="btn btn--ghost btn--sm" onClick={() => open(r, 'return')}>
                                <i className="fas fa-rotate-left" /> Return
                              </button>
                            )}
                            {r.verification_status !== 'verified' && (
                              <button className="btn btn--success btn--sm" onClick={() => open(r, 'verify')}>
                                <i className="fas fa-check" /> Verify
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ))}

      <Pagination meta={meta} onPageChange={setPage} />

      <Modal
        open={!!target}
        onClose={() => setTarget(null)}
        title={target?.action === 'return' ? 'Return for correction' : 'Verify record'}
        footer={<>
          <button className="btn btn--ghost" onClick={() => setTarget(null)}>Cancel</button>
          <button
            className={`btn ${target?.action === 'return' ? 'btn--warning' : 'btn--success'}`}
            onClick={submit}
            disabled={saving || (target?.action === 'return' && !remarks.trim())}
          >
            {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : (target?.action === 'return' ? 'Return' : 'Verify')}
          </button>
        </>}
      >
        {target && (
          <>
            <p style={{ marginBottom: 'var(--space-4)' }}>
              <strong>{target.row.title}</strong><br />
              <span style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
                {TYPE_LABELS[target.row.record_type]} · {target.row.first_name} {target.row.last_name}
              </span>
            </p>
            <div className="form-group">
              <label className="form-label">
                Remarks {target.action === 'return' && <span className="required">*</span>}
              </label>
              <textarea
                className="form-input form-textarea" rows={4} maxLength={500}
                value={remarks}
                onChange={e => setRemarks(e.target.value)}
                placeholder={target.action === 'return'
                  ? 'What should the faculty member correct or attach?'
                  : 'Optional note on the evidence checked'}
              />
              <span className="form-hint">
                {target.action === 'return'
                  ? 'The faculty member is notified with these remarks.'
                  : 'Once verified, the record counts in reports, compliance, clearance and certificates.'}
              </span>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
