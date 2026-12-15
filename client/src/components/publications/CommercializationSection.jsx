import { useFetch } from '../../hooks/useFetch.js';
import LoadError from '../ui/LoadError.jsx';
import { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { commercializationApi } from '../../api/commercializationApi';
import VerificationBadge from '../ui/VerificationBadge.jsx';
import { proposalsApi } from '../../api/proposalsApi';
import { techTransferApi } from '../../api/techTransferApi';
import Modal from '../ui/Modal.jsx';
import ConfirmDialog from '../ui/ConfirmDialog.jsx';
import { formatDate, formatBudget } from '../../utils/helpers.js';
import { useLiveRefresh } from '../../hooks/useLiveRefresh.js';
import { useOptionalToast } from '../../components/ui/Toast.jsx';
import { reportRefreshError } from '../../utils/backgroundRefresh.js';
import {
  COMMERCIALIZATION_STAGES, COMMERCIALIZATION_STAGE_COLORS, PARTNER_TYPES,
} from '../../utils/constants.js';

/**
 * The third tab on the Publications page.
 *
 * Publication and Presentation were already covered here — `publications` for
 * the papers, dissemination_records of type conference_presentation for the
 * talks — so commercialization joins them as a tab rather than as its own
 * screen. Technology Transfer is deliberately elsewhere: it is a pipeline the
 * office manages, not an output a researcher reports.
 */

const emptyForm = {
  product_name: '', description: '', proposal_id: '', tech_transfer_id: '',
  stage: 'under_assessment', readiness_level: '', market: '',
  partner_name: '', partner_type: '', launch_date: '',
  revenue_to_date: '', units_sold: '', remarks: '',
};

function StageBadge({ stage }) {
  const style = COMMERCIALIZATION_STAGE_COLORS[stage] || COMMERCIALIZATION_STAGE_COLORS.potential;
  return (
    <span style={{
      background: style.bg, color: style.color,
      padding: '3px 10px', borderRadius: 999,
      fontSize: 'var(--text-xs)', fontWeight: 600, whiteSpace: 'nowrap',
    }}>
      {COMMERCIALIZATION_STAGES[stage] || stage}
    </span>
  );
}

export default function CommercializationSection({ user, recordEditor }) {
  const canWrite = ['admin', 'coordinator', 'faculty'].includes(user?.role);
  const isManager = ['admin', 'coordinator'].includes(user?.role);
  const [searchParams, setSearchParams] = useSearchParams();
  const record = useFetch(recordEditor ? '/commercialization' : null, { id: recordEditor?.id });
  const requestedProposalId = searchParams.get('proposal_id');

  const [records, setRecords] = useState([]);
  const [proposals, setProposals] = useState([]);
  const [transfers, setTransfers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const [confirmTarget, setConfirmTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const toast = useOptionalToast();
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const fetchRecords = useCallback(({ silent = false, background = false } = {}) => {
    if (!silent && !background) setLoading(true);
    commercializationApi.list({
      per_page: 100,
      ...(requestedProposalId ? { proposal_id: requestedProposalId } : {}),
    })
      .then(r => setRecords(r.data.data || []))
      .catch(e => {
        // A live (silent) or after-save (background) refresh keeps the rows on
        // screen; only the after-save one reports the failure.
        if (background) reportRefreshError(toastRef.current, e);
        else if (!silent) setError(e.response?.data?.error || 'Failed to load commercialization records.');
      })
      .finally(() => setLoading(false));
  }, [requestedProposalId]);

  useEffect(() => {
    if (!recordEditor) fetchRecords();
  }, [fetchRecords, recordEditor]);
  // Another account added, edited, verified or returned a record.
  useLiveRefresh(['commercialization', 'verification'], () => { if (!recordEditor) fetchRecords({ silent: true }); });

  // Both only feed dropdowns in the form.
  useEffect(() => {
    if (!canWrite) return;
    proposalsApi.list({ per_page: 200 })
      .then(r => setProposals(r.data.data || []))
      .catch(() => setProposals([]));
    techTransferApi.list({ per_page: 100 })
      .then(r => setTransfers(r.data.data || []))
      .catch(() => setTransfers([]));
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
        ...(propTitle ? { product_name: propTitle } : {}),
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
      launch_date: rec.launch_date ? rec.launch_date.slice(0, 10) : '',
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
  // openEdit is stable (plain function); records/searchParams are the real deps
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recordEditor, records, searchParams.toString()]);

  const mayModify = useCallback((rec) => isManager || rec.instructor_id === user?.instructor_id,
    [isManager, user?.instructor_id]);
  const selectedRecord = record.data?.data?.[0];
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
    if (!form.product_name.trim()) { setFormError('Product name is required.'); return; }

    setSaving(true);
    try {
      if (editing) {
        await commercializationApi.update(editing.id, form);
      } else {
        await commercializationApi.create(form);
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
      await commercializationApi.remove(confirmTarget.id);
      setConfirmTarget(null);
      fetchRecords({ background: true });
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to delete record.');
    } finally { setDeleting(false); }
  };


  const editor = (
    <Modal
      open={modalOpen}
      onClose={closeEditor}
      title={editing ? 'Edit Commercialization' : 'Add Commercialization'}
      size="lg"
      footer={<>
        <button className="btn btn--ghost" onClick={closeEditor}>Cancel</button>
        <button type="submit" form="comm-form" className="btn btn--primary" disabled={saving}>
          {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : (editing ? 'Save Changes' : 'Create')}
        </button>
      </>}
    >
      <form id="comm-form" onSubmit={handleSubmit}>
        {formError && <div className="alert alert--danger" style={{ marginBottom: 16 }}>{formError}</div>}

        <div className="form-group">
          <label className="form-label">Product / Service Name *</label>
          <input className="form-input" value={form.product_name} onChange={upd('product_name')} required />
        </div>

        <div className="form-group">
          <label className="form-label">Description</label>
          <textarea className="form-input" rows={3} value={form.description} onChange={upd('description')} />
        </div>

        <div className="form-row">
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">Stage</label>
            <select className="form-select" value={form.stage} onChange={upd('stage')}>
              {Object.entries(COMMERCIALIZATION_STAGES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">Readiness Level (TRL 1–9)</label>
            <input type="number" min="1" max="9" className="form-input"
                   value={form.readiness_level} onChange={upd('readiness_level')} />
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">Launch Date</label>
            <input type="date" className="form-input" value={form.launch_date} onChange={upd('launch_date')} />
          </div>
        </div>

        <div className="form-row">
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">Originating Proposal</label>
            <select className="form-select" value={form.proposal_id} onChange={upd('proposal_id')}>
              <option value="">— None —</option>
              {proposals.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">Technology Transfer Case</label>
            <select className="form-select" value={form.tech_transfer_id} onChange={upd('tech_transfer_id')}>
              <option value="">— None —</option>
              {transfers.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
          </div>
        </div>

        <div className="form-row">
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">Market</label>
            <input className="form-input" value={form.market} onChange={upd('market')}
                   placeholder="e.g. Smallholder farms, Region VIII" />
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
            <label className="form-label">Revenue to Date (₱)</label>
            <input type="number" min="0" step="0.01" className="form-input"
                   value={form.revenue_to_date} onChange={upd('revenue_to_date')} />
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">Units Sold</label>
            <input type="number" min="0" className="form-input"
                   value={form.units_sold} onChange={upd('units_sold')} />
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
      <Modal open title="Edit Commercialization" onClose={closeEditor}>
        {record.error ? <LoadError compact message={record.error} onRetry={record.refetch} />
          : record.loading || editableRecord ? <p role="status">Loading record...</p>
            : <p role="alert">This record is unavailable for editing.</p>}
      </Modal>
    );
  }

  return (
    <>
      {/* Research Update context banner */}
      {fromUpdate && (
        <div style={{
          marginBottom: 16,
          padding: '10px 16px',
          borderRadius: 8,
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

      {error && <div className="alert alert--danger" style={{ marginBottom: 20 }}>{error}</div>}

      {canWrite && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 20 }}>
          <button className="btn btn--primary" onClick={openCreate}>
            <i className="fas fa-plus" /> Add Commercialization
          </button>
        </div>
      )}

      {loading ? (
        <div className="card" style={{ padding: 'var(--space-8)', textAlign: 'center' }}>
          <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
        </div>
      ) : records.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <i className="fas fa-store empty-state__icon" />
            <h3 className="empty-state__title">No commercialization records</h3>
            <p className="empty-state__body">
              Record a product once research output shows commercial potential.
            </p>
          </div>
        </div>
      ) : (
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          <div style={{ overflowX: 'auto' }}>
            <table className="table" style={{ minWidth: 940 }}>
              <thead>
                <tr>
                  <th style={{ paddingLeft: 20, paddingRight: 8, width: 36 }}>#</th>
                  <th>Product / Service</th>
                  <th>Stage</th>
                  <th style={{ width: 50 }}>TRL</th>
                  <th>Market</th>
                  <th>Partner</th>
                  <th>Launch</th>
                  <th>Revenue</th>
                  <th>Units</th>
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
                    <td style={{ maxWidth: 260 }}>
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)', lineHeight: 1.3 }}>{rec.product_name}</div>
                      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
                        {rec.first_name} {rec.last_name}
                      </div>
                      {rec.tech_transfer_title && (
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
                          <i className="fas fa-lightbulb" style={{ marginRight: 3 }} />{rec.tech_transfer_title}
                        </div>
                      )}
                      {rec.proposal_title && (
                        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
                          <i className="fas fa-file-alt" style={{ marginRight: 3 }} />{rec.proposal_title}
                        </div>
                      )}
                    </td>
                    <td><StageBadge stage={rec.stage} /></td>
                    <td style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', textAlign: 'center' }}>
                      {rec.readiness_level != null ? `TRL ${rec.readiness_level}` : '—'}
                    </td>
                    <td style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', maxWidth: 160 }}>
                      {rec.market || '—'}
                    </td>
                    <td style={{ fontSize: 'var(--text-sm)', maxWidth: 140 }}>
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
                      {rec.launch_date ? formatDate(rec.launch_date) : '—'}
                    </td>
                    <td style={{ fontSize: 'var(--text-sm)', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                      {rec.revenue_to_date != null ? formatBudget(rec.revenue_to_date) : '—'}
                    </td>
                    <td style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', textAlign: 'center' }}>
                      {rec.units_sold != null ? rec.units_sold.toLocaleString() : '—'}
                    </td>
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

      {editor}

      <ConfirmDialog
        open={!!confirmTarget}
        onClose={() => setConfirmTarget(null)}
        onConfirm={handleDelete}
        title="Delete Record?"
        message={`"${confirmTarget?.product_name || ''}" will be removed.`}
        confirmText="Delete"
        loading={deleting}
        danger
      />
    </>
  );
}
