import { useFetch } from '../hooks/useFetch.js';
import LoadError from '../components/ui/LoadError.jsx';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { techTransferApi } from '../api/techTransferApi';
import VerificationBadge from '../components/ui/VerificationBadge.jsx';
import { proposalsApi } from '../api/proposalsApi';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useToast } from '../components/ui/Toast.jsx';
import Modal from '../components/ui/Modal.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import FlashMessage from '../components/ui/FlashMessage.jsx';
import Pagination from '../components/ui/Pagination.jsx';
import { formatDate } from '../utils/helpers.js';
import EmptyState from '../components/ui/EmptyState.jsx';
import { useLiveRefresh } from '../hooks/useLiveRefresh.js';
import { reportRefreshError } from '../utils/backgroundRefresh.js';
import {
  TECH_TRANSFER_STAGES, TECH_TRANSFER_STAGE_ORDER, IP_TYPES, IP_STATUSES, TRANSFER_MODES,
  PARTNER_TYPES, TECH_TRANSFER_STATUS, TECH_TRANSFER_STATUS_COLORS,
} from '../utils/constants.js';

const emptyForm = {
  title: '', description: '', proposal_id: '', stage: 'for_assessment', status: 'active',
  ip_status: 'none', ip_type: '', ip_application_no: '', ip_registration_no: '', ip_filing_date: '', ip_grant_date: '',
  transfer_mode: '', partner_name: '', partner_type: '',
  agreement_ref: '', agreement_date: '', agreement_end_date: '', remarks: '',
};

function StatusBadge({ status }) {
  const style = TECH_TRANSFER_STATUS_COLORS[status] || TECH_TRANSFER_STATUS_COLORS.active;
  return (
    <span style={{
      background: style.bg, color: style.color,
      padding: '3px 10px', borderRadius: 999,
      fontSize: 'var(--text-xs)', fontWeight: 600, whiteSpace: 'nowrap',
    }}>
      {TECH_TRANSFER_STATUS[status] || status}
    </span>
  );
}

/**
 * The pipeline as a row of dots, filled up to the case's current stage —
 * a real marker (a bigger, ringed dot) on the current one, solid dots
 * behind it, hollow dots ahead. The full sequence is still one hover away
 * via the title tooltip, but the row itself only needs to print the
 * current stage's name, so it no longer forces every row in the table
 * onto six or seven lines.
 */
function StageTrack({ stage }) {
  const reached = TECH_TRANSFER_STAGE_ORDER.indexOf(stage);
  const fullSequence = TECH_TRANSFER_STAGE_ORDER.map((s) => TECH_TRANSFER_STAGES[s]).join(' › ');
  return (
    <div
      style={{ display: 'flex', alignItems: 'center', gap: 6 }}
      title={`Pipeline: ${fullSequence} — currently at ${TECH_TRANSFER_STAGES[stage] || stage}`}
    >
      <div style={{ display: 'flex', alignItems: 'center' }}>
        {TECH_TRANSFER_STAGE_ORDER.map((s, i) => (
          <span key={s} style={{ display: 'flex', alignItems: 'center' }}>
            <span
              style={i === reached ? {
                width: 10, height: 10, borderRadius: '50%',
                background: 'var(--color-primary)',
                boxShadow: '0 0 0 3px color-mix(in srgb, var(--color-primary) 20%, transparent)',
                flexShrink: 0,
              } : {
                width: 6, height: 6, borderRadius: '50%',
                background: i < reached ? 'var(--color-primary)' : 'transparent',
                border: i < reached ? 'none' : '1.5px solid var(--border-color)',
                flexShrink: 0,
              }}
            />
            {i < TECH_TRANSFER_STAGE_ORDER.length - 1 && (
              <span style={{ width: 10, height: 1.5, background: i < reached ? 'var(--color-primary)' : 'var(--border-color)' }} />
            )}
          </span>
        ))}
      </div>
      <span style={{ fontSize: 'var(--text-xs)', fontWeight: 700, color: 'var(--color-primary)', whiteSpace: 'nowrap' }}>
        {TECH_TRANSFER_STAGES[stage] || stage}
      </span>
    </div>
  );
}

export default function TechTransfer({ recordEditor } = {}) {
  const { user } = useAuth();
  const toast = useToast();
  const canWrite = ['admin', 'coordinator', 'faculty'].includes(user?.role);
  const isManager = ['admin', 'coordinator'].includes(user?.role);
  const [searchParams, setSearchParams] = useSearchParams();
  const record = useFetch(recordEditor ? '/tech-transfers/' + recordEditor.id : null);
  const requestedProposalId = searchParams.get('proposal_id');

  const [records, setRecords] = useState([]);
  const [meta, setMeta] = useState(null);
  const [proposals, setProposals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [confirmTarget, setConfirmTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // silent: a live refresh keeps the current rows instead of flashing the loader.
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const fetchRecords = useCallback(({ silent = false, background = false } = {}) => {
    if (!silent && !background) setLoading(true);
    const params = { page, per_page: 20 };
    if (search) params.search = search;
    if (stageFilter) params.stage = stageFilter;
    if (statusFilter) params.status = statusFilter;
    if (requestedProposalId) params.proposal_id = requestedProposalId;

    techTransferApi.list(params)
      .then(r => { setRecords(r.data.data || []); setMeta(r.data.meta || null); })
      .catch(e => {
        // A live (silent) or after-save (background) refresh keeps the rows on
        // screen; only the after-save one reports the failure.
        if (background) reportRefreshError(toastRef.current, e);
        else if (!silent) setError(e.response?.data?.error || 'Failed to load technology transfer records.');
      })
      .finally(() => setLoading(false));
  }, [page, search, stageFilter, statusFilter, requestedProposalId]);

  useEffect(() => {
    if (!recordEditor) fetchRecords();
  }, [fetchRecords, recordEditor]);
  // Another account added, edited, verified or returned a record.
  useLiveRefresh(['tech_transfer', 'verification'], () => { if (!recordEditor) fetchRecords({ silent: true }); });
  useEffect(() => {
    if (!recordEditor) document.title = 'Technology Transfer | EVSU RMEIMS';
  }, [recordEditor]);
  useEffect(() => { setPage(1); }, [search, stageFilter, statusFilter]);

  // Only needed to populate the "originating proposal" dropdown in the form.
  useEffect(() => {
    if (!canWrite) return;
    proposalsApi.list({ per_page: 200 })
      .then(r => setProposals(r.data.data || []))
      .catch(() => setProposals([]));
  }, [canWrite]);

  const upd = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormError('');
    setModalOpen(true);
  };

  useEffect(() => {
    if (recordEditor) return;
    if (searchParams.get('new') === '1' || searchParams.get('create') === '1') {
      const propId = searchParams.get('proposal_id');
      const propTitle = searchParams.get('title');
      setEditing(null);
      setForm({
        ...emptyForm,
        ...(propId ? { proposal_id: propId } : {}),
        ...(propTitle ? { title: propTitle } : {}),
      });
      setFormError('');
      setModalOpen(true);
      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete('new');
      nextParams.delete('create');
      nextParams.delete('proposal_id');
      nextParams.delete('title');
      setSearchParams(nextParams, { replace: true });
    }
  }, [recordEditor, searchParams, setSearchParams]);

  const openEdit = useCallback((rec) => {
    setEditing(rec);
    setForm({
      ...emptyForm,
      ...Object.fromEntries(Object.keys(emptyForm).map(k => [k, rec[k] ?? ''])),
      // <input type="date"> only accepts YYYY-MM-DD, so trim the time the API sends.
      ip_filing_date:     rec.ip_filing_date ? rec.ip_filing_date.slice(0, 10) : '',
      ip_grant_date:      rec.ip_grant_date ? rec.ip_grant_date.slice(0, 10) : '',
      agreement_date:     rec.agreement_date ? rec.agreement_date.slice(0, 10) : '',
      agreement_end_date: rec.agreement_end_date ? rec.agreement_end_date.slice(0, 10) : '',
    });
    setFormError('');
    setModalOpen(true);
  }, []);

  // Auto-open the edit modal when arriving with ?edit=<id> (e.g. from Research Update)
  useEffect(() => {
    if (recordEditor) return;
    const editId = searchParams.get('edit');
    if (!editId || records.length === 0) return;
    const rec = records.find(r => String(r.id) === editId);
    if (!rec) return;
    openEdit(rec);
    const next = new URLSearchParams(searchParams);
    next.delete('edit');
    setSearchParams(next, { replace: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordEditor, records, searchParams.toString()]);

  const mayModify = useCallback((rec) => isManager || rec.instructor_id === user?.instructor_id,
    [isManager, user?.instructor_id]);
  const selectedRecord = record.data;
  const editableRecord = recordEditor && selectedRecord && String(selectedRecord.id) === String(recordEditor.id) &&
    mayModify(selectedRecord) ? selectedRecord : null;
  useEffect(() => {
    if (editableRecord) openEdit(editableRecord);
  }, [editableRecord, openEdit]);

  const closeEditor = () => {
    if (recordEditor) {
      if (!saving) recordEditor.onClose();
    } else {
      setModalOpen(false);
    }
  };

  const fromUpdate = searchParams.get('from') === 'update';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.title.trim()) { setFormError('Title is required.'); return; }

    // The API treats an omitted key as "leave alone" and an empty string as
    // "clear", so send every field — a cleared partner has to actually clear.
    const payload = { ...form };

    setSaving(true);
    try {
      if (editing) {
        await techTransferApi.update(editing.id, payload);
        if (!recordEditor) toast.success('Technology transfer record updated.');
      } else {
        await techTransferApi.create(payload);
        toast.success('Technology transfer record created.');
      }
      if (recordEditor) {
        recordEditor.onSaved();
      } else {
        setModalOpen(false);
        fetchRecords({ background: true });
      }
    } catch (err) {
      setFormError(err.response?.data?.error || 'Failed to save record.');
    } finally { setSaving(false); }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await techTransferApi.remove(confirmTarget.id);
      toast.success('Record deleted.');
      setConfirmTarget(null);
      fetchRecords({ background: true });
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to delete record.');
    } finally { setDeleting(false); }
  };


  const editor = (
    <Modal
      open={modalOpen}
      onClose={closeEditor}
      title={editing ? 'Edit Technology Transfer Case' : 'New Technology Transfer Case'}
      size="lg"
      footer={<>
        <button className="btn btn--ghost" onClick={closeEditor}>Cancel</button>
        <button type="submit" form="tt-form" className="btn btn--primary" disabled={saving}>
          {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : (editing ? 'Save Changes' : 'Create')}
        </button>
      </>}
    >
      <form id="tt-form" onSubmit={handleSubmit}>
        <FlashMessage inline type="danger" message={formError} onClose={() => setFormError('')} />

        <div className="form-group">
          <label className="form-label">Technology / Title *</label>
          <input className="form-input" value={form.title} onChange={upd('title')} required
                 placeholder="e.g. Low-cost Soil Moisture Sensor" />
        </div>

        <div className="form-group">
          <label className="form-label">Description</label>
          <textarea className="form-input" rows={3} value={form.description} onChange={upd('description')} />
        </div>

        <div className="form-row">
          <div className="form-group" style={{ flex: 2 }}>
            <label className="form-label">Originating Proposal</label>
            <select className="form-select" value={form.proposal_id} onChange={upd('proposal_id')}>
              <option value="">— None —</option>
              {proposals.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">Stage</label>
            <select className="form-select" value={form.stage} onChange={upd('stage')}>
              {Object.entries(TECH_TRANSFER_STAGES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">Status</label>
            <select className="form-select" value={form.status} onChange={upd('status')}>
              {Object.entries(TECH_TRANSFER_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
        </div>

        <h4 style={{ margin: 'var(--space-4) 0 var(--space-2)', fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
          Intellectual Property
        </h4>
        <div className="form-row">
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">IP Status</label>
            <select className="form-select" value={form.ip_status || 'none'} onChange={upd('ip_status')}>
              {Object.entries(IP_STATUSES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">IP Type</label>
            <select className="form-select" value={form.ip_type} onChange={upd('ip_type')}>
              <option value="">— None —</option>
              {Object.entries(IP_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">Application No.</label>
            <input className="form-input" value={form.ip_application_no} onChange={upd('ip_application_no')} />
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">Registration No.</label>
            <input className="form-input" value={form.ip_registration_no} onChange={upd('ip_registration_no')} />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">Filing Date</label>
            <input type="date" className="form-input" value={form.ip_filing_date} onChange={upd('ip_filing_date')} />
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">Grant Date</label>
            <input type="date" className="form-input" value={form.ip_grant_date} onChange={upd('ip_grant_date')} />
          </div>
        </div>

        <h4 style={{ margin: 'var(--space-4) 0 var(--space-2)', fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
          Transfer &amp; Partner
        </h4>
        <div className="form-row">
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">Transfer Mode</label>
            <select className="form-select" value={form.transfer_mode} onChange={upd('transfer_mode')}>
              <option value="">— None —</option>
              {Object.entries(TRANSFER_MODES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">Partner</label>
            <input className="form-input" value={form.partner_name} onChange={upd('partner_name')} />
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">Partner Type</label>
            <select className="form-select" value={form.partner_type} onChange={upd('partner_type')}>
              <option value="">— None —</option>
              {Object.entries(PARTNER_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
        </div>
        <div className="form-row">
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">Agreement Ref.</label>
            <input className="form-input" value={form.agreement_ref} onChange={upd('agreement_ref')} />
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">Agreement Date</label>
            <input type="date" className="form-input" value={form.agreement_date} onChange={upd('agreement_date')} />
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">Agreement Ends</label>
            <input type="date" className="form-input" value={form.agreement_end_date} onChange={upd('agreement_end_date')} />
          </div>
        </div>

        <div className="form-group">
          <label className="form-label">Remarks</label>
          <textarea className="form-input" rows={2} value={form.remarks} onChange={upd('remarks')} />
        </div>
      </form>
    </Modal>
  );

  if (recordEditor) {
    if (modalOpen) return editor;
    return (
      <Modal open title="Edit Technology Transfer Case" onClose={closeEditor}>
        {record.error ? <LoadError compact message={record.error} onRetry={record.refetch} />
          : record.loading || editableRecord ? <p role="status">Loading record...</p>
            : <p role="alert">This record is unavailable for editing.</p>}
      </Modal>
    );
  }

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Technology Transfer</h1>
          <p className="content__subtitle">
            Track each technology from assessment to transfer and utilization, with its IP protection alongside.
          </p>
        </div>
        {canWrite && (
          <div className="content__actions">
            <button className="btn btn--primary" onClick={openCreate}>
              <i className="fas fa-plus" /> New Case
            </button>
          </div>
        )}
      </div>

      <FlashMessage type="danger" message={error} onClose={() => setError('')} />

      {/* Research Update context banner */}
      {fromUpdate && (
        <div style={{
          marginBottom: 16, padding: '10px 16px', borderRadius: 8,
          background: 'linear-gradient(90deg, #fffbeb, #fef3c7)',
          border: '1px solid #fcd34d',
          display: 'flex', alignItems: 'center', gap: 12,
          fontSize: '0.82rem', color: '#92400e',
        }}>
          <i className="fas fa-rotate-left" style={{ color: '#d97706' }} />
          <span style={{ flex: 1 }}>
            <strong>Research Update — </strong>
            Edit this record, then go back and mark it as <strong>Updated</strong>.
          </span>
          <Link
            to="/my-update"
            className="btn btn--sm btn--ghost"
            style={{ color: '#b45309', border: '1px solid #f59e0b', whiteSpace: 'nowrap' }}
          >
            <i className="fas fa-arrow-left" /> Back to Research Update
          </Link>
        </div>
      )}

      {/* ── Filters ── */}
      <div className="card" style={{ marginBottom: 'var(--space-4)' }}>
        <div className="form-row" style={{ marginBottom: 0 }}>
          <div className="form-group" style={{ flex: 2, marginBottom: 0 }}>
            <label className="form-label">Search</label>
            <input className="form-input" value={search} onChange={(e) => setSearch(e.target.value)}
                   placeholder="Technology or partner name" />
          </div>
          <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
            <label className="form-label">Stage</label>
            <select className="form-select" value={stageFilter} onChange={(e) => setStageFilter(e.target.value)}>
              <option value="">All stages</option>
              {Object.entries(TECH_TRANSFER_STAGES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ flex: 1, marginBottom: 0 }}>
            <label className="form-label">Status</label>
            <select className="form-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All statuses</option>
              {Object.entries(TECH_TRANSFER_STATUS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* ── Cases ── */}
      {loading ? (
        <div className="card" style={{ padding: 'var(--space-8)', textAlign: 'center' }}>
          <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
        </div>
      ) : records.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="fa-lightbulb"
            title="No technology transfer cases"
            body={canWrite
              ? 'Start at For Assessment — the IP status and the partner can be filled in as the case moves.'
              : 'Nothing has been disclosed yet.'}
            filtered={!!(search || stageFilter || statusFilter)}
            onClearFilters={() => { setSearch(''); setStageFilter(''); setStatusFilter(''); }}
          />
        </div>
      ) : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div className="table-scroll">
            <table className="table" style={{ minWidth: 960 }}>
              <thead>
                <tr>
                  <th style={{ paddingLeft: 20, paddingRight: 8, width: 36 }}>#</th>
                  <th>Title</th>
                  <th>Stage</th>
                  <th>IP Type</th>
                  <th>Partner</th>
                  <th>Mode</th>
                  <th>Agreement</th>
                  <th>Status</th>
                  <th>Verification</th>
                  {canWrite && <th style={{ width: 80 }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {records.map((rec, i) => (
                  <tr key={rec.id}>
                    <td style={{ paddingLeft: 20, paddingRight: 8, color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}>
                      {i + 1}
                    </td>
                    <td style={{ maxWidth: 280 }}>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.3 }} title={rec.title}>
                        {rec.title?.length > 58 ? rec.title.substring(0, 58) + '…' : rec.title}
                      </div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
                        {rec.first_name} {rec.last_name}
                        {rec.ip_application_no && ` · App. ${rec.ip_application_no}`}
                        {rec.ip_registration_no && ` · Reg. ${rec.ip_registration_no}`}
                      </div>
                      {rec.proposal_title && (
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
                          <i className="fas fa-file-alt" style={{ marginRight: 3 }} />{rec.proposal_title}
                        </div>
                      )}
                    </td>
                    <td style={{ minWidth: 200 }}>
                      <StageTrack stage={rec.stage} />
                    </td>
                    <td style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {rec.ip_type ? IP_TYPES[rec.ip_type] || rec.ip_type : '—'}
                    </td>
                    <td style={{ fontSize: 'var(--text-sm)', maxWidth: 160 }}>
                      {rec.partner_name ? (
                        <>
                          <div style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{rec.partner_name}</div>
                          {rec.partner_type && (
                            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                              {PARTNER_TYPES[rec.partner_type] || rec.partner_type}
                            </div>
                          )}
                        </>
                      ) : '—'}
                    </td>
                    <td style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {rec.transfer_mode ? TRANSFER_MODES[rec.transfer_mode] || rec.transfer_mode : '—'}
                    </td>
                    <td style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                      {rec.agreement_date ? formatDate(rec.agreement_date) : '—'}
                      {rec.agreement_end_date && (
                        <div style={{ fontSize: 'var(--text-xs)' }}>→ {formatDate(rec.agreement_end_date)}</div>
                      )}
                    </td>
                    <td><StatusBadge status={rec.status} /></td>
                    <td><VerificationBadge record={rec} /></td>
                    {canWrite && (
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          {mayModify(rec) && (
                            <button className="btn btn--warning btn--icon btn--sm" title="Edit" onClick={() => openEdit(rec)}>
                              <i className="fas fa-pen" />
                            </button>
                          )}
                          {mayModify(rec) && (
                            <button className="btn btn--danger btn--icon btn--sm" title="Delete"
                                    onClick={() => setConfirmTarget(rec)}>
                              <i className="fas fa-trash-alt" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Pagination meta={meta} onPageChange={setPage} />

      {/* ── Create / edit ── */}
      {editor}

      <ConfirmDialog
        open={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
        onConfirm={handleDelete}
        title="Delete Case?"
        message={`"${confirmTarget?.title || ''}" will be removed from the technology transfer register.`}
        confirmText="Delete"
        loading={deleting}
        danger
      />
    </div>
  );
}
