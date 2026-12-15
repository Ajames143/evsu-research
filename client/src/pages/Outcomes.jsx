import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { outcomesApi } from '../api/outcomesApi';
import { formatDate } from '../utils/helpers.js';
import FlashMessage from '../components/ui/FlashMessage.jsx';
import { ProgressSkeleton } from '../components/ui/Skeleton.jsx';
import Pagination from '../components/ui/Pagination.jsx';
import ProposalComboBox from '../components/ui/ProposalComboBox.jsx';
import { FEATURES } from '../config/features.js';
import { useConfirm } from '../components/ui/ConfirmDialog.jsx';
import LoadError from '../components/ui/LoadError.jsx';
import { useLiveRefresh } from '../hooks/useLiveRefresh.js';

const emptyIndicatorForm = { proposal_id: '', name: '', unit: '', baseline_value: '', target_value: '', target_date: '' };
const emptyMilestoneForm = { proposal_id: '', title: '', due_date: '' };

export default function Outcomes() {
  const confirm = useConfirm();
  const { user } = useAuth();
  const isReviewer = ['admin', 'coordinator'].includes(user?.role);
  // Faculty own their indicators and milestones; managers act on any. Staff and
  // Director read only, matching the API guards.
  const canWrite = ['admin', 'coordinator', 'faculty'].includes(user?.role);

  const [flash, setFlash] = useState(null);
  const [showIndicatorForm, setShowIndicatorForm] = useState(false);
  const [showMilestoneForm, setShowMilestoneForm] = useState(false);
  const [indicatorForm, setIndicatorForm] = useState(emptyIndicatorForm);
  const [milestoneForm, setMilestoneForm] = useState(emptyMilestoneForm);
  const [readingForms, setReadingForms] = useState({}); // { [indicatorId]: { actual_value, as_of_date, remarks } }
  const [saving, setSaving] = useState(false);
  const [editingIndicator, setEditingIndicator] = useState(null); // { id, name, unit, baseline_value, target_value, target_date }
  const [editingMilestone, setEditingMilestone] = useState(null); // { id, title, due_date }
  const [indicatorPage, setIndicatorPage] = useState(1);
  const [milestonePage, setMilestonePage] = useState(1);

  const { data: indicatorData, loading: loadingIndicators, error: indicatorError, refetch: refetchIndicators, refresh: refreshIndicators } =
    useFetch(FEATURES.outcomeIndicators ? '/outcomes/indicators' : null, { page: indicatorPage, per_page: 20 });
  const { data: milestoneData, loading: loadingMilestones, error: milestoneError, refetch: refetchMilestones, refresh: refreshMilestones } =
    useFetch('/outcomes/milestones', { page: milestonePage, per_page: 20 });
  // Another account changed an indicator or milestone.
  useLiveRefresh(['outcome', 'research'], () => { refreshIndicators?.(); refreshMilestones?.(); });
  // ProposalComboBox fetches server-side with search — no row cap.

  const indicators   = indicatorData?.data || [];
  const indicatorMeta = indicatorData?.meta || null;
  const milestones   = milestoneData?.data || [];
  const milestoneMeta = milestoneData?.meta || null;

  const indicatorOffset = indicatorMeta ? (indicatorMeta.page - 1) * indicatorMeta.per_page : 0;
  const milestoneOffset = milestoneMeta ? (milestoneMeta.page - 1) * milestoneMeta.per_page : 0;

  const updIndicator = (k) => (e) => setIndicatorForm(f => ({ ...f, [k]: e.target.value }));
  const updMilestone = (k) => (e) => setMilestoneForm(f => ({ ...f, [k]: e.target.value }));

  const handleCreateIndicator = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await outcomesApi.createIndicator(indicatorForm);
      setFlash({ type: 'success', msg: 'Indicator created.' });
      setShowIndicatorForm(false);
      setIndicatorForm(emptyIndicatorForm);
      setIndicatorPage(1);
      refetchIndicators();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to save indicator.' });
    } finally { setSaving(false); }
  };

  const handleCreateMilestone = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await outcomesApi.createMilestone(milestoneForm);
      setFlash({ type: 'success', msg: 'Milestone created.' });
      setShowMilestoneForm(false);
      setMilestoneForm(emptyMilestoneForm);
      setMilestonePage(1);
      refetchMilestones();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to save milestone.' });
    } finally { setSaving(false); }
  };

  const handleMilestoneStatus = async (milestone, status) => {
    try {
      await outcomesApi.updateMilestone(milestone.id, { status });
      refetchMilestones();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to update milestone.' });
    }
  };

  const updReading = (indicatorId, k) => (e) =>
    setReadingForms(f => ({ ...f, [indicatorId]: { ...f[indicatorId], [k]: e.target.value } }));

  const handleLogReading = async (indicatorId) => {
    const reading = readingForms[indicatorId];
    if (!reading?.actual_value || !reading?.as_of_date) {
      setFlash({ type: 'danger', msg: 'Actual value and date are required to log a reading.' });
      return;
    }
    try {
      await outcomesApi.addReading(indicatorId, reading);
      setFlash({ type: 'success', msg: 'Reading logged.' });
      setReadingForms(f => ({ ...f, [indicatorId]: {} }));
      refetchIndicators();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to log reading.' });
    }
  };

  const handleDeleteIndicator = async (ind) => {
    if (!(await confirm({ title: 'Delete indicator?', message: `"${ind.name}" will be permanently deleted. This cannot be undone.`, confirmText: 'Delete', danger: true }))) return;
    try {
      await outcomesApi.removeIndicator(ind.id);
      setFlash({ type: 'success', msg: 'Indicator deleted.' });
      refetchIndicators();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to delete indicator.' });
    }
  };

  const handleSaveIndicator = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await outcomesApi.updateIndicator(editingIndicator.id, {
        name: editingIndicator.name,
        unit: editingIndicator.unit,
        baseline_value: editingIndicator.baseline_value,
        target_value: editingIndicator.target_value,
        target_date: editingIndicator.target_date,
      });
      setFlash({ type: 'success', msg: 'Indicator updated.' });
      setEditingIndicator(null);
      refetchIndicators();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to update indicator.' });
    } finally { setSaving(false); }
  };

  const handleDeleteMilestone = async (m) => {
    if (!(await confirm({ title: 'Delete milestone?', message: `"${m.title}" will be permanently deleted. This cannot be undone.`, confirmText: 'Delete', danger: true }))) return;
    try {
      await outcomesApi.removeMilestone(m.id);
      setFlash({ type: 'success', msg: 'Milestone deleted.' });
      refetchMilestones();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to delete milestone.' });
    }
  };

  const handleSaveMilestone = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await outcomesApi.updateMilestone(editingMilestone.id, {
        title: editingMilestone.title,
        due_date: editingMilestone.due_date,
      });
      setFlash({ type: 'success', msg: 'Milestone updated.' });
      setEditingMilestone(null);
      refetchMilestones();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to update milestone.' });
    } finally { setSaving(false); }
  };

  const loading = loadingIndicators || loadingMilestones;
  const error = indicatorError || milestoneError;

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Outcomes &amp; Milestones</h1>
          <p className="content__subtitle">
            {FEATURES.outcomeIndicators
              ? 'Track measurable indicators (target vs. actual) and dated milestones per proposal.'
              : 'Track dated milestones per proposal.'}
          </p>
        </div>
        {canWrite && (
          <div className="content__actions" style={{ display: 'flex', gap: 'var(--space-2)' }}>
            <button className="btn btn--ghost" onClick={() => setShowMilestoneForm(s => !s)}>
              <i className={`fas ${showMilestoneForm ? 'fa-times' : 'fa-plus'}`} /> Milestone
            </button>
            {FEATURES.outcomeIndicators && (
            <button className="btn btn--primary" onClick={() => setShowIndicatorForm(s => !s)}>
              <i className={`fas ${showIndicatorForm ? 'fa-times' : 'fa-plus'}`} /> Indicator
            </button>
            )}
          </div>
        )}
      </div>

      {flash && <FlashMessage type={flash.type} message={flash.msg} onClose={() => setFlash(null)} />}

      {showIndicatorForm && canWrite && (
        <div className="card" style={{ marginBottom: 'var(--space-5)' }}>
          <h3 className="card__title" style={{ marginBottom: 'var(--space-5)' }}>
            <i className="fas fa-bullseye" style={{ color: 'var(--color-primary)', marginRight: 'var(--space-2)' }} />
            New Indicator
          </h3>
          <form onSubmit={handleCreateIndicator}>
            <div className="form-group">
              <label className="form-label">Proposal <span className="required">*</span></label>
              <ProposalComboBox
                id="indicator-proposal"
                value={indicatorForm.proposal_id}
                onChange={(id) => setIndicatorForm(f => ({ ...f, proposal_id: id }))}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Indicator Name <span className="required">*</span></label>
              <input className="form-input" value={indicatorForm.name} onChange={updIndicator('name')} required
                     placeholder="e.g. Number of farmers trained" />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Unit</label>
                <input className="form-input" value={indicatorForm.unit} onChange={updIndicator('unit')} placeholder="e.g. persons, %" />
              </div>
              <div className="form-group">
                <label className="form-label">Baseline</label>
                <input type="number" step="any" className="form-input" value={indicatorForm.baseline_value} onChange={updIndicator('baseline_value')} />
              </div>
              <div className="form-group">
                <label className="form-label">Target <span className="required">*</span></label>
                <input type="number" step="any" className="form-input" value={indicatorForm.target_value} onChange={updIndicator('target_value')} required />
              </div>
              <div className="form-group">
                <label className="form-label">Target Date</label>
                <input type="date" className="form-input" value={indicatorForm.target_date} onChange={updIndicator('target_date')} />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
              <button type="submit" className="btn btn--primary" disabled={saving}>
                {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : <><i className="fas fa-save" /> Save Indicator</>}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setShowIndicatorForm(false)}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {showMilestoneForm && canWrite && (
        <div className="card" style={{ marginBottom: 'var(--space-5)' }}>
          <h3 className="card__title" style={{ marginBottom: 'var(--space-5)' }}>
            <i className="fas fa-flag-checkered" style={{ color: 'var(--color-primary)', marginRight: 'var(--space-2)' }} />
            New Milestone
          </h3>
          <form onSubmit={handleCreateMilestone}>
            <div className="form-group">
              <label className="form-label">Proposal <span className="required">*</span></label>
              <ProposalComboBox
                id="milestone-proposal"
                value={milestoneForm.proposal_id}
                onChange={(id) => setMilestoneForm(f => ({ ...f, proposal_id: id }))}
                required
              />
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Title <span className="required">*</span></label>
                <input className="form-input" value={milestoneForm.title} onChange={updMilestone('title')} required
                       placeholder="e.g. Submit ethics protocol" />
              </div>
              <div className="form-group">
                <label className="form-label">Due Date <span className="required">*</span></label>
                <input type="date" className="form-input" value={milestoneForm.due_date} onChange={updMilestone('due_date')} required />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
              <button type="submit" className="btn btn--primary" disabled={saving}>
                {saving ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : <><i className="fas fa-save" /> Save Milestone</>}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setShowMilestoneForm(false)}>Cancel</button>
            </div>
          </form>
        </div>
      )}

      {loading && <ProgressSkeleton />}
      {error && <LoadError message={error} onRetry={() => { if (indicatorError) refetchIndicators(); if (milestoneError) refetchMilestones(); }} />}

      {!loading && !error && (
        <>
          {FEATURES.outcomeIndicators && (<>
          <h3 style={{ marginBottom: 'var(--space-3)', color: 'var(--text-primary)' }}>Indicators</h3>
          <div className="card" style={{ padding: 0, overflow: 'hidden', marginBottom: 'var(--space-6)' }}>
            {indicators.length === 0 ? (
              <div className="empty-state">
                <i className="fas fa-bullseye empty-state__icon" />
                <h3 className="empty-state__title">No indicators yet</h3>
                <p className="empty-state__body">Click "Indicator" above to define your first target.</p>
              </div>
            ) : (
              <div className="table-scroll">
                <table className="table" style={{ minWidth: 1020 }}>
                  <thead>
                    <tr>
                      <th className="table__rownum" style={{ paddingLeft: 24 }}>#</th>
                      <th>Indicator</th>
                      <th>Proposal</th>
                      <th>Baseline</th>
                      <th>Target</th>
                      <th>Target Date</th>
                      <th>Progress</th>
                      <th>Log Reading</th>
                      {canWrite && <th style={{ paddingRight: 24, width: 80 }}></th>}
                    </tr>
                  </thead>
                  <tbody>
                    {indicators.map((ind, i) => {
                      const latest = ind.latest_actual;
                      const pct = ind.target_value > 0 && latest != null ? Math.min(100, Math.round((latest / ind.target_value) * 100)) : null;
                      const isEditing = editingIndicator?.id === ind.id;
                      if (isEditing) {
                        return (
                          <tr key={ind.id} style={{ background: 'var(--bg-secondary)' }}>
                            <td colSpan={canWrite ? 9 : 8} style={{ padding: 'var(--space-3) var(--space-4)' }}>
                              <form onSubmit={handleSaveIndicator} style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                                <div className="form-group" style={{ margin: 0, minWidth: 200, flex: 2 }}>
                                  <label className="form-label" style={{ fontSize: 'var(--text-xs)' }}>Name *</label>
                                  <input className="form-input" required value={editingIndicator.name}
                                    onChange={e => setEditingIndicator(ei => ({ ...ei, name: e.target.value }))} />
                                </div>
                                <div className="form-group" style={{ margin: 0, minWidth: 90 }}>
                                  <label className="form-label" style={{ fontSize: 'var(--text-xs)' }}>Unit</label>
                                  <input className="form-input" value={editingIndicator.unit}
                                    onChange={e => setEditingIndicator(ei => ({ ...ei, unit: e.target.value }))} placeholder="persons" />
                                </div>
                                <div className="form-group" style={{ margin: 0, minWidth: 90 }}>
                                  <label className="form-label" style={{ fontSize: 'var(--text-xs)' }}>Baseline</label>
                                  <input type="number" step="any" className="form-input" value={editingIndicator.baseline_value}
                                    onChange={e => setEditingIndicator(ei => ({ ...ei, baseline_value: e.target.value }))} />
                                </div>
                                <div className="form-group" style={{ margin: 0, minWidth: 90 }}>
                                  <label className="form-label" style={{ fontSize: 'var(--text-xs)' }}>Target *</label>
                                  <input type="number" step="any" className="form-input" required value={editingIndicator.target_value}
                                    onChange={e => setEditingIndicator(ei => ({ ...ei, target_value: e.target.value }))} />
                                </div>
                                <div className="form-group" style={{ margin: 0, minWidth: 130 }}>
                                  <label className="form-label" style={{ fontSize: 'var(--text-xs)' }}>Target Date</label>
                                  <input type="date" className="form-input" value={editingIndicator.target_date}
                                    onChange={e => setEditingIndicator(ei => ({ ...ei, target_date: e.target.value }))} />
                                </div>
                                <div style={{ display: 'flex', gap: 'var(--space-2)', alignSelf: 'flex-end', paddingBottom: 2 }}>
                                  <button type="submit" className="btn btn--primary btn--sm" disabled={saving}>
                                    {saving ? <i className="fas fa-spinner fa-spin" /> : <><i className="fas fa-check" /> Save</>}
                                  </button>
                                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditingIndicator(null)}>Cancel</button>
                                </div>
                              </form>
                            </td>
                          </tr>
                        );
                      }
                      return (
                        <tr key={ind.id}>
                          <td className="table__rownum" style={{ paddingLeft: 24 }}>{indicatorOffset + i + 1}</td>
                          <td style={{ fontWeight: 600 }}>{ind.name}</td>
                          <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>{ind.proposal_title}</td>
                          <td style={{ fontVariantNumeric: 'tabular-nums' }}>{ind.baseline_value ?? '—'}</td>
                          <td style={{ fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{ind.target_value} {ind.unit || ''}</td>
                          <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)', whiteSpace: 'nowrap' }}>
                            {ind.target_date ? formatDate(ind.target_date) : '—'}
                          </td>
                          <td style={{ minWidth: 170 }}>
                            {pct === null ? <span style={{ color: 'var(--text-muted)' }}>—</span> : (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                                <div className="progress-bar" style={{ flex: 1 }}>
                                  <div
                                    className={`progress-bar__fill${pct >= 100 ? ' progress-bar__fill--complete' : ''}`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                                <span style={{
                                  fontWeight: 700, fontVariantNumeric: 'tabular-nums',
                                  color: pct >= 100 ? 'var(--color-success)' : 'var(--color-primary)',
                                }}>
                                  {pct}%
                                </span>
                              </div>
                            )}
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                              <input type="number" step="any" className="form-input" style={{ width: 90 }} placeholder="Actual"
                                     value={readingForms[ind.id]?.actual_value || ''} onChange={updReading(ind.id, 'actual_value')} />
                              <input type="date" className="form-input" style={{ width: 140 }}
                                     value={readingForms[ind.id]?.as_of_date || ''} onChange={updReading(ind.id, 'as_of_date')} />
                              <button className="btn btn--ghost btn--icon btn--sm" title="Log reading" onClick={() => handleLogReading(ind.id)}>
                                <i className="fas fa-plus" />
                              </button>
                            </div>
                          </td>
                          {canWrite && (
                            <td style={{ paddingRight: 24, whiteSpace: 'nowrap' }}>
                              <button
                                className="btn btn--warning btn--icon btn--sm"
                                title="Edit indicator"
                                onClick={() => setEditingIndicator({
                                  id: ind.id,
                                  name: ind.name,
                                  unit: ind.unit || '',
                                  baseline_value: ind.baseline_value ?? '',
                                  target_value: ind.target_value,
                                  target_date: ind.target_date ? ind.target_date.slice(0, 10) : '',
                                })}
                              >
                                <i className="fas fa-pencil-alt" />
                              </button>
                              <button
                                className="btn btn--danger btn--icon btn--sm"
                                title="Delete indicator"
                                style={{ color: 'var(--color-danger)', marginLeft: 2 }}
                                onClick={() => handleDeleteIndicator(ind)}
                              >
                                <i className="fas fa-trash" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <Pagination meta={indicatorMeta} onPageChange={setIndicatorPage} />
          </>)}

          <h3 style={{ marginBottom: 'var(--space-3)', color: 'var(--text-primary)' }}>Milestones</h3>
          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            {milestones.length === 0 ? (
              <div className="empty-state">
                <i className="fas fa-flag-checkered empty-state__icon" />
                <h3 className="empty-state__title">No milestones yet</h3>
                <p className="empty-state__body">Click "Milestone" above to add your first checkpoint.</p>
              </div>
            ) : (
              <div className="table-scroll">
                <table className="table" style={{ minWidth: 760 }}>
                  <thead>
                    <tr>
                      <th className="table__rownum" style={{ paddingLeft: 24 }}>#</th>
                      <th>Milestone</th>
                      <th>Proposal</th>
                      <th>Due Date</th>
                      <th>Status</th>
                      {canWrite && <th style={{ paddingRight: 24, width: 80 }}></th>}
                    </tr>
                  </thead>
                  <tbody>
                    {milestones.map((m, i) => {
                      const overdue = m.status !== 'done' && new Date(m.due_date) < new Date(new Date().toDateString());
                      const isEditing = editingMilestone?.id === m.id;
                      if (isEditing) {
                        return (
                          <tr key={m.id} style={{ background: 'var(--bg-secondary)' }}>
                            <td colSpan={canWrite ? 6 : 5} style={{ padding: 'var(--space-3) var(--space-4)' }}>
                              <form onSubmit={handleSaveMilestone} style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', alignItems: 'flex-end' }}>
                                <div className="form-group" style={{ margin: 0, minWidth: 220, flex: 2 }}>
                                  <label className="form-label" style={{ fontSize: 'var(--text-xs)' }}>Title *</label>
                                  <input className="form-input" required value={editingMilestone.title}
                                    onChange={e => setEditingMilestone(em => ({ ...em, title: e.target.value }))} />
                                </div>
                                <div className="form-group" style={{ margin: 0, minWidth: 140 }}>
                                  <label className="form-label" style={{ fontSize: 'var(--text-xs)' }}>Due Date *</label>
                                  <input type="date" className="form-input" required value={editingMilestone.due_date}
                                    onChange={e => setEditingMilestone(em => ({ ...em, due_date: e.target.value }))} />
                                </div>
                                <div style={{ display: 'flex', gap: 'var(--space-2)', alignSelf: 'flex-end', paddingBottom: 2 }}>
                                  <button type="submit" className="btn btn--primary btn--sm" disabled={saving}>
                                    {saving ? <i className="fas fa-spinner fa-spin" /> : <><i className="fas fa-check" /> Save</>}
                                  </button>
                                  <button type="button" className="btn btn--ghost btn--sm" onClick={() => setEditingMilestone(null)}>Cancel</button>
                                </div>
                              </form>
                            </td>
                          </tr>
                        );
                      }
                      return (
                        <tr key={m.id}>
                          <td className="table__rownum" style={{ paddingLeft: 24 }}>{milestoneOffset + i + 1}</td>
                          <td style={{ fontWeight: 600 }}>{m.title}</td>
                          <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>{m.proposal_title}</td>
                          <td style={{ whiteSpace: 'nowrap', fontSize: 'var(--text-sm)', color: overdue ? 'var(--color-danger)' : 'var(--text-muted)' }}>
                            {formatDate(m.due_date)}{overdue && ' · Overdue'}
                          </td>
                          <td>
                            <select
                              className="form-select"
                              style={{ width: 150 }}
                              value={m.status}
                              onChange={(e) => handleMilestoneStatus(m, e.target.value)}
                            >
                              <option value="pending">Pending</option>
                              <option value="in_progress">In Progress</option>
                              <option value="done">Done</option>
                            </select>
                          </td>
                          {canWrite && (
                            <td style={{ paddingRight: 24, whiteSpace: 'nowrap' }}>
                              <button
                                className="btn btn--warning btn--icon btn--sm"
                                title="Edit milestone"
                                onClick={() => setEditingMilestone({
                                  id: m.id,
                                  title: m.title,
                                  due_date: m.due_date ? m.due_date.slice(0, 10) : '',
                                })}
                              >
                                <i className="fas fa-pencil-alt" />
                              </button>
                              <button
                                className="btn btn--danger btn--icon btn--sm"
                                title="Delete milestone"
                                style={{ color: 'var(--color-danger)', marginLeft: 2 }}
                                onClick={() => handleDeleteMilestone(m)}
                              >
                                <i className="fas fa-trash" />
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          <Pagination meta={milestoneMeta} onPageChange={setMilestonePage} />
        </>
      )}
    </div>
  );
}
