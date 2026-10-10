import { useState } from 'react';
import { useFetch } from '../../hooks/useFetch.js';
import api from '../../api/axios.js';
import { useToast } from '../ui/Toast.jsx';
import Modal from '../ui/Modal.jsx';
import FlashMessage from '../ui/FlashMessage.jsx';
import { formatDate, rowNumber } from '../../utils/helpers.js';
import { useConfirm } from '../ui/ConfirmDialog.jsx';
import LoadError from '../ui/LoadError.jsx';

/**
 * Reporting periods (migration 084) — semesters, academic years and the like,
 * defined once and offered wherever a period is picked: update cycles and the
 * date filters on the research list.
 */
const EMPTY = { name: '', period_type: 'semester', starts_on: '', ends_on: '' };

export default function ReportingPeriodsManager() {
  const confirm = useConfirm();
  const toast = useToast();
  const { data, loading, error, refetch } = useFetch('/reporting-periods', { all: '1' });
  const periods = data?.data || [];
  const types = data?.types || {};

  const [editing, setEditing] = useState(null); // null closed, {} new, row to edit
  const [form, setForm] = useState(EMPTY);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const upd = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const open = (row) => {
    setEditing(row || {});
    setForm(row ? { name: row.name, period_type: row.period_type, starts_on: row.starts_on, ends_on: row.ends_on } : EMPTY);
    setFormError('');
  };

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editing.id) await api.put(`/reporting-periods/${editing.id}`, form);
      else await api.post('/reporting-periods', form);
      toast.success('Reporting period saved.');
      setEditing(null);
      refetch();
    } catch (err) {
      setFormError(err.response?.data?.error || 'Failed to save the period.');
    } finally { setSaving(false); }
  };

  const toggle = async (row) => {
    try {
      await api.put(`/reporting-periods/${row.id}`, { is_active: !row.is_active });
      refetch();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to update the period.');
    }
  };

  const remove = async (row) => {
    if (!(await confirm({ title: `Delete ${row.name}?`, message: 'This reporting period will be removed.', confirmText: 'Delete', danger: true }))) return;
    try {
      await api.delete(`/reporting-periods/${row.id}`);
      toast.success('Reporting period deleted.');
      refetch();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to delete the period.');
    }
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 'var(--space-4)', marginBottom: 'var(--space-4)' }}>
        <div>
          <h2 className="card__title" style={{ margin: 0 }}>Reporting Periods</h2>
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', marginTop: 4 }}>
            Semesters and academic years offered when opening an update cycle and as date filters on the research list.
          </p>
        </div>
        <button className="btn btn--primary" onClick={() => open(null)} style={{ flexShrink: 0 }}>
          <i className="fas fa-plus" /> New Period
        </button>
      </div>

      {error && <LoadError message={error} onRetry={refetch} />}

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: 'var(--space-8)', textAlign: 'center' }}><div className="spinner spinner--md" style={{ margin: '0 auto' }} /></div>
        ) : periods.length === 0 ? (
          <div className="empty-state">
            <i className="fas fa-calendar-days empty-state__icon" />
            <h3 className="empty-state__title">No reporting periods yet</h3>
            <p className="empty-state__body">Add one, e.g. "Semester 1, AY 2026-2027".</p>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th className="table__rownum" style={{ paddingLeft: 24 }}>#</th>
                  <th>Period</th>
                  <th>Type</th>
                  <th>Dates</th>
                  <th>Status</th>
                  <th style={{ paddingRight: 24 }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {periods.map((p, i) => (
                  <tr key={p.id} style={{ opacity: p.is_active ? 1 : 0.55 }}>
                    <td className="table__rownum" style={{ paddingLeft: 24 }}>{rowNumber(i)}</td>
                    <td style={{ fontWeight: 600 }}>{p.name}</td>
                    <td style={{ fontSize: 'var(--text-sm)' }}>{types[p.period_type] || p.period_type}</td>
                    <td style={{ fontSize: 'var(--text-sm)', whiteSpace: 'nowrap' }}>{formatDate(p.starts_on)} – {formatDate(p.ends_on)}</td>
                    <td>
                      <span className={`badge ${p.is_active ? 'badge--approved' : 'badge--rejected'}`}>{p.is_active ? 'Active' : 'Disabled'}</span>
                    </td>
                    <td style={{ paddingRight: 24 }}>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button className="btn btn--ghost btn--icon btn--sm" title="Edit" onClick={() => open(p)}><i className="fas fa-pen" /></button>
                        <button className="btn btn--ghost btn--icon btn--sm" title={p.is_active ? 'Disable' : 'Enable'} onClick={() => toggle(p)}>
                          <i className={`fas ${p.is_active ? 'fa-ban' : 'fa-check'}`} />
                        </button>
                        <button className="btn btn--ghost btn--icon btn--sm" title="Delete" style={{ color: 'var(--color-danger)' }} onClick={() => remove(p)}>
                          <i className="fas fa-trash" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit Reporting Period' : 'New Reporting Period'}
        footer={<>
          <button className="btn btn--ghost" onClick={() => setEditing(null)}>Cancel</button>
          <button type="submit" form="period-form" className="btn btn--primary" disabled={saving}>
            {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : 'Save'}
          </button>
        </>}
      >
        <form id="period-form" onSubmit={save}>
          <FlashMessage type="danger" message={formError} onClose={() => setFormError('')} />
          <div className="form-group">
            <label className="form-label">Name *</label>
            <input className="form-input" value={form.name} onChange={upd('name')} maxLength={100} required placeholder="Semester 1, AY 2026-2027" />
          </div>
          <div className="form-group">
            <label className="form-label">Type *</label>
            <select className="form-input" value={form.period_type} onChange={upd('period_type')}>
              {Object.entries(types).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Starts *</label>
              <input type="date" className="form-input" value={form.starts_on} onChange={upd('starts_on')} required />
            </div>
            <div className="form-group">
              <label className="form-label">Ends *</label>
              <input type="date" className="form-input" value={form.ends_on} onChange={upd('ends_on')} required />
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
