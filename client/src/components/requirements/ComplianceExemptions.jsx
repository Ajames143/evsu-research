import { useState, useEffect, useCallback } from 'react';
import { researchRequirementsApi } from '../../api/researchRequirementsApi';
import Modal from '../ui/Modal.jsx';
import FlashMessage from '../ui/FlashMessage.jsx';
import { useConfirm } from '../ui/ConfirmDialog.jsx';

const THRESHOLDS = [
  { key: 'min_proposals',        label: 'Proposals' },
  { key: 'min_publications',     label: 'Publications' },
  { key: 'min_completed_papers', label: 'Completed Papers' },
];

const describe = (e) => {
  const set = THRESHOLDS.filter(t => e[t.key] !== null && e[t.key] !== undefined);
  return set.length === 0
    ? 'Fully exempt'
    : `Adjusted: ${set.map(t => `${t.label} ${e[t.key]}`).join(', ')}`;
};

/**
 * Exempt a faculty member from their rank's requirement for a date window, or
 * change what they owe in it. Leaving every threshold blank exempts them;
 * filling one replaces only that threshold.
 */
export function ExemptionModal({ row, defaultWindow, onClose, onSaved }) {
  const [form, setForm] = useState({ starts_on: '', ends_on: '', reason: '', min_proposals: '', min_publications: '', min_completed_papers: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (row) {
      setForm({ starts_on: defaultWindow?.starts_on || '', ends_on: defaultWindow?.ends_on || '', reason: '', min_proposals: '', min_publications: '', min_completed_papers: '' });
      setError('');
    }
  }, [row, defaultWindow]);

  const set = (key) => (e) => setForm(f => ({ ...f, [key]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await researchRequirementsApi.createExemption({ faculty_id: row.faculty_id, ...form });
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to save the exemption.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={!!row}
      onClose={onClose}
      title={row ? `Exempt or Adjust — ${row.name}` : 'Exempt or Adjust'}
      size="md"
      footer={(
        <>
          <button type="button" className="btn btn--ghost" onClick={onClose}>Cancel</button>
          <button type="submit" form="compliance-exemption-form" className="btn btn--primary" disabled={saving}>
            {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : 'Save'}
          </button>
        </>
      )}
    >
      <form id="compliance-exemption-form" onSubmit={submit}>
        <FlashMessage type="danger" message={error} onClose={() => setError('')} />
        {row && (
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', marginBottom: 16 }}>
            {row.academic_rank || 'This rank'} requires {row.min_proposals} proposal(s), {row.min_publications} publication(s)
            and {row.min_completed_papers} completed paper(s). Leave the thresholds blank to exempt fully, or fill in
            only the ones that change.
          </p>
        )}

        <div className="form-row">
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">From *</label>
            <input type="date" className="form-input" value={form.starts_on} onChange={set('starts_on')} required />
          </div>
          <div className="form-group" style={{ flex: 1 }}>
            <label className="form-label">To *</label>
            <input type="date" className="form-input" value={form.ends_on} onChange={set('ends_on')} required />
          </div>
        </div>

        <div className="form-row">
          {THRESHOLDS.map(t => (
            <div key={t.key} className="form-group" style={{ flex: 1 }}>
              <label className="form-label">{t.label}</label>
              <input type="number" min="0" step="1" className="form-input" value={form[t.key]} onChange={set(t.key)} placeholder="Rank's" />
            </div>
          ))}
        </div>

        <div className="form-group">
          <label className="form-label">Reason and authority *</label>
          <textarea
            className="form-input"
            rows={3}
            maxLength={500}
            value={form.reason}
            onChange={set('reason')}
            placeholder="e.g. Study leave approved under BOR Resolution No. …"
            required
          />
        </div>
      </form>
    </Modal>
  );
}

/** The exemptions on record, newest first, with revoke. */
export function ExemptionList({ refreshKey, onChanged }) {
  const confirm = useConfirm();
  const [rows, setRows] = useState([]);
  const [showRevoked, setShowRevoked] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    researchRequirementsApi.exemptions({ include_revoked: showRevoked ? 'true' : undefined })
      .then(r => setRows(r.data))
      .catch(e => setError(e.response?.data?.error || 'Failed to load exemptions.'));
  }, [showRevoked]);

  useEffect(() => { load(); }, [load, refreshKey]);

  const revoke = async (e) => {
    if (!(await confirm({ title: 'Revoke exemption?', message: `${e.faculty_name}'s rank requirement will apply again.`, confirmText: 'Revoke', icon: 'fa-user-slash' }))) return;
    try {
      await researchRequirementsApi.revokeExemption(e.id);
      load();
      onChanged();
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to revoke the exemption.');
    }
  };

  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden', marginTop: 24 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '16px 24px' }}>
        <h2 className="card__title" style={{ margin: 0 }}>Exemptions and Adjusted Requirements</h2>
        <label style={{ fontSize: 'var(--text-sm)', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <input type="checkbox" checked={showRevoked} onChange={e => setShowRevoked(e.target.checked)} /> Show revoked
        </label>
      </div>
      <FlashMessage type="danger" message={error} onClose={() => setError('')} />
      <div className="table-scroll">
        <table className="table" style={{ minWidth: 820 }}>
          <thead>
            <tr>
              <th style={{ paddingLeft: 24 }}>Faculty</th>
              <th>Period</th>
              <th>Effect</th>
              <th>Reason</th>
              <th style={{ paddingRight: 24 }} />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={5} style={{ padding: 32, textAlign: 'center', color: 'var(--text-muted)' }}>
                  No exemptions on record. Use “Exempt / Adjust” on a faculty row above.
                </td>
              </tr>
            ) : rows.map(e => (
              <tr key={e.id} style={{ opacity: e.revoked_at ? 0.55 : 1 }}>
                <td style={{ paddingLeft: 24, fontWeight: 500 }}>{e.faculty_name}</td>
                <td style={{ whiteSpace: 'nowrap' }}>{e.starts_on} – {e.ends_on}</td>
                <td>{describe(e)}</td>
                <td style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)' }}>{e.reason}</td>
                <td style={{ paddingRight: 24, textAlign: 'right' }}>
                  {e.revoked_at
                    ? <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Revoked</span>
                    : <button type="button" className="btn btn--ghost btn--sm" onClick={() => revoke(e)}>Revoke</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
