import { useEffect, useRef, useState } from 'react';
import { useFetch } from '../../hooks/useFetch.js';
import { proposalsApi } from '../../api/proposalsApi';
import StatusBadge from '../ui/StatusBadge.jsx';
import FlashMessage from '../ui/FlashMessage.jsx';
import Modal from '../ui/Modal.jsx';
import { formatDate } from '../../utils/helpers.js';
import { useConfirm } from '../ui/ConfirmDialog.jsx';
import LoadError from '../ui/LoadError.jsx';

/**
 * Policy Utilization — how this research is becoming policy (migration 091):
 * Potential → Recommendation Prepared → Submitted to Stakeholder → Adopted →
 * Implemented. The researcher or ORME records it; ORME verifies it, and only
 * verified records count.
 */
const EMPTY = { title: '', stage: 'potential', stakeholder: '', stage_date: '', policy_id: '', description: '' };

export default function PolicyUtilizationPanel({ proposalId, autoOpen = false, onAutoOpenHandled }) {
  const confirm = useConfirm();
  const { data, loading, error: loadError, refetch } = useFetch(`/proposals/${proposalId}/policy-utilizations`);
  const [editing, setEditing] = useState(null); // null closed, {} new, row to edit
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [flash, setFlash] = useState(null);
  const autoOpenHandled = useRef(false);

  useEffect(() => {
    if (!autoOpen) {
      autoOpenHandled.current = false;
      return;
    }
    if (!data?.can_write || autoOpenHandled.current) return;
    autoOpenHandled.current = true;
    setEditing({});
    setForm(EMPTY);
    setError('');
    onAutoOpenHandled?.();
  }, [autoOpen, data?.can_write, onAutoOpenHandled]);

  if (loadError) return <LoadError compact message={loadError} onRetry={refetch} />;
  if (loading || !data) return null;
  if (!data.records.length && !data.can_write) return null;

  const open = (row) => {
    setEditing(row || {});
    setForm(row ? {
      title: row.title, stage: row.stage, stakeholder: row.stakeholder || '',
      stage_date: row.stage_date || '', policy_id: row.policy_id || '', description: row.description || '',
    } : EMPTY);
    setError('');
  };
  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (editing?.id) await proposalsApi.updatePolicyUtilization(editing.id, form);
      else await proposalsApi.createPolicyUtilization(proposalId, form);
      setEditing(null);
      setFlash({ type: 'success', msg: 'Saved. ORME will verify it before it counts.' });
      refetch();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save.');
    } finally { setBusy(false); }
  };

  const remove = async (row) => {
    if (!(await confirm({ title: 'Remove policy utilization?', message: `"${row.title}" will be removed from this research.`, confirmText: 'Remove', danger: true }))) return;
    try {
      await proposalsApi.removePolicyUtilization(row.id);
      refetch();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to remove.' });
    }
  };

  const showsPolicy = ['adopted', 'implemented'].includes(form.stage);

  return (
    <div className="card" style={{ padding: 'var(--space-6)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-3)', marginBottom: 'var(--space-4)' }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 'var(--text-base)', color: 'var(--text-primary)' }}>
            Policy Utilization
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
            Recommendations and policies drawn from this research
          </div>
        </div>
        {data.can_write && (
          <button className="btn btn--ghost btn--sm" onClick={() => open(null)}>
            <i className="fas fa-plus" /> Add
          </button>
        )}
      </div>

      {flash && <FlashMessage type={flash.type} message={flash.msg} onClose={() => setFlash(null)} />}

      {data.records.length === 0 ? (
        <p className="form-hint" style={{ margin: 0 }}>None recorded yet.</p>
      ) : data.records.map(r => (
        <div key={r.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border-color-subtle)' }}>
          <div className="cluster" style={{ gap: 'var(--space-2)', alignItems: 'center' }}>
            <strong style={{ fontSize: 'var(--text-sm)' }}>{r.title}</strong>
            <span className="badge badge--sm" style={{
              background: ['adopted', 'implemented'].includes(r.stage) ? 'var(--color-success-light)' : 'var(--color-info-light)',
              color: ['adopted', 'implemented'].includes(r.stage) ? 'var(--color-success)' : 'var(--color-info)',
            }}>{data.stages[r.stage] || r.stage}</span>
            <StatusBadge status={r.verification_status} />
            {data.can_write && (
              <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 4 }}>
                <button className="btn btn--ghost btn--sm" onClick={() => open(r)}>Edit</button>
                <button className="btn btn--ghost btn--sm" onClick={() => remove(r)} aria-label={`Remove ${r.title}`}>
                  <i className="fas fa-trash" />
                </button>
              </span>
            )}
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 2 }}>
            {[r.stakeholder, r.stage_date && formatDate(r.stage_date),
              r.policy_title && `Register: ${r.policy_number ? `${r.policy_number} · ` : ''}${r.policy_title}`].filter(Boolean).join(' · ')}
          </div>
          {r.verification_status === 'returned' && r.verification_remarks && (
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-warning)', marginTop: 2 }}>
              Returned: {r.verification_remarks}
            </div>
          )}
        </div>
      ))}

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit Policy Utilization' : 'Add Policy Utilization'}
        footer={(
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setEditing(null)}>Cancel</button>
            <button type="submit" form="policy-utilization-form" className="btn btn--primary" disabled={busy}>
              {busy ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : 'Save'}
            </button>
          </>
        )}
      >
        <form id="policy-utilization-form" onSubmit={save}>
          <FlashMessage type="danger" message={error} onClose={() => setError('')} />
          <div className="form-group">
            <label className="form-label">Policy or recommendation *</label>
            <input className="form-input" value={form.title} onChange={set('title')} maxLength={300} required />
          </div>
          <div className="form-row">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Stage *</label>
              <select className="form-select" value={form.stage} onChange={set('stage')}>
                {Object.entries(data.stages).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Date reached</label>
              <input type="date" className="form-input" value={form.stage_date} onChange={set('stage_date')} />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Stakeholder</label>
            <input className="form-input" value={form.stakeholder} onChange={set('stakeholder')} maxLength={200}
                   placeholder="e.g. City Council of Tacloban, DepEd Region VIII" />
          </div>
          {showsPolicy && data.policies.length > 0 && (
            <div className="form-group">
              <label className="form-label">Policy in the register</label>
              <select className="form-select" value={form.policy_id} onChange={set('policy_id')}>
                <option value="">— Not in the register —</option>
                {data.policies.map(p => (
                  <option key={p.id} value={p.id}>{p.policy_number ? `${p.policy_number} · ` : ''}{p.title}</option>
                ))}
              </select>
            </div>
          )}
          <div className="form-group">
            <label className="form-label">Evidence and notes</label>
            <textarea className="form-input" rows={3} value={form.description} onChange={set('description')} maxLength={1000}
                      placeholder="Resolution, memorandum or certificate of utilization that shows this stage." />
          </div>
        </form>
      </Modal>
    </div>
  );
}
