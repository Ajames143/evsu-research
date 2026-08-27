import { useState } from 'react';
import { useAuth } from '../contexts/AuthContext.jsx';
import { useFetch } from '../hooks/useFetch.js';
import { outcomesApi } from '../api/outcomesApi';
import { formatDate, rowNumber } from '../utils/helpers.js';
import FlashMessage from '../components/ui/FlashMessage.jsx';
import { ProgressSkeleton } from '../components/ui/Skeleton.jsx';

const emptyIndicatorForm = { proposal_id: '', name: '', unit: '', baseline_value: '', target_value: '', target_date: '' };
const emptyMilestoneForm = { proposal_id: '', title: '', due_date: '' };

export default function Outcomes() {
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

  const { data: indicatorData, loading: loadingIndicators, error: indicatorError, refetch: refetchIndicators } = useFetch('/outcomes/indicators');
  const { data: milestoneData, loading: loadingMilestones, error: milestoneError, refetch: refetchMilestones } = useFetch('/outcomes/milestones');
  const { data: proposalData } = useFetch('/proposals?per_page=200');
  const proposals = proposalData?.data || [];

  const indicators = indicatorData?.data || [];
  const milestones = milestoneData?.data || [];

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

  const loading = loadingIndicators || loadingMilestones;
  const error = indicatorError || milestoneError;

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Outcomes &amp; Milestones</h1>
          <p className="content__subtitle">Track measurable indicators (target vs. actual) and dated milestones per proposal.</p>
        </div>
        {canWrite && (
          <div className="content__actions" style={{ display: 'flex', gap: 'var(--space-2)' }}>
            <button className="btn btn--ghost" onClick={() => setShowMilestoneForm(s => !s)}>
              <i className={`fas ${showMilestoneForm ? 'fa-times' : 'fa-plus'}`} /> Milestone
            </button>
            <button className="btn btn--primary" onClick={() => setShowIndicatorForm(s => !s)}>
              <i className={`fas ${showIndicatorForm ? 'fa-times' : 'fa-plus'}`} /> Indicator
            </button>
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
              <select className="form-select" value={indicatorForm.proposal_id} onChange={updIndicator('proposal_id')} required>
                <option value="">— Select a proposal —</option>
                {proposals.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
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
              <select className="form-select" value={milestoneForm.proposal_id} onChange={updMilestone('proposal_id')} required>
                <option value="">— Select a proposal —</option>
                {proposals.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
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
      {error && <div className="alert alert--danger">{error}</div>}

      {!loading && !error && (
        <>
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
                      <th style={{ paddingRight: 24 }}>Log Reading</th>
                    </tr>
                  </thead>
                  <tbody>
                    {indicators.map((ind, i) => {
                      const latest = ind.latest_actual;
                      const pct = ind.target_value > 0 && latest != null ? Math.min(100, Math.round((latest / ind.target_value) * 100)) : null;
                      return (
                        <tr key={ind.id}>
                          <td className="table__rownum" style={{ paddingLeft: 24 }}>{rowNumber(i)}</td>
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
                          <td style={{ paddingRight: 24 }}>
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
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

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
                      <th style={{ paddingRight: 24 }}>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {milestones.map((m, i) => {
                      const overdue = m.status !== 'done' && new Date(m.due_date) < new Date(new Date().toDateString());
                      return (
                        <tr key={m.id}>
                          <td className="table__rownum" style={{ paddingLeft: 24 }}>{rowNumber(i)}</td>
                          <td style={{ fontWeight: 600 }}>{m.title}</td>
                          <td style={{ color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>{m.proposal_title}</td>
                          <td style={{ whiteSpace: 'nowrap', fontSize: 'var(--text-sm)', color: overdue ? 'var(--color-danger)' : 'var(--text-muted)' }}>
                            {formatDate(m.due_date)}{overdue && ' · Overdue'}
                          </td>
                          <td style={{ paddingRight: 24 }}>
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
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
