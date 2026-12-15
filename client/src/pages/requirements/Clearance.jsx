import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { clearanceApi } from '../../api/clearanceApi';
import { authApi } from '../../api/authApi';
import { useToast } from '../../components/ui/Toast.jsx';
import StatusBadge from '../../components/ui/StatusBadge.jsx';
import FlashMessage from '../../components/ui/FlashMessage.jsx';
import Modal from '../../components/ui/Modal.jsx';
import { reportRefreshError } from '../../utils/backgroundRefresh.js';
import { ACADEMIC_RANKS, cycleYearOptions } from '../../utils/constants.js';

/**
 * Faculty research clearance for one period.
 *
 * Clearance reads what the system already holds: output recorded on or before
 * the period's cutoff, measured against the same rank thresholds the Research
 * Requirements screen sets. Nothing is entered here — a publication filed in
 * May is what June clears against.
 *
 * The verdict is computed, and the roster recomputes on every load. Running
 * the period snapshots it, so the record can still answer "was this member
 * cleared in June 2026?" after July's output arrives. An override sits beside
 * the computed verdict rather than replacing it.
 */

const fmtDate = (ds) => (ds
  ? new Date(ds).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })
  : '—');

/** "actual / required" — muted when the rank requires none. */
function RatioCell({ actual, required }) {
  const met = Number(required) === 0 || Number(actual) >= Number(required);
  return (
    <span style={{
      fontWeight: 600,
      color: Number(required) === 0 ? 'var(--text-muted)' : (met ? 'var(--color-success)' : 'var(--color-danger)'),
    }}>
      {actual} / {required}
    </span>
  );
}

function SummaryTile({ label, value, color }) {
  return (
    <div className="card" style={{ padding: 'var(--space-4) var(--space-5)', flex: 1, minWidth: '9rem' }}>
      <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', fontWeight: 500, marginBottom: 2 }}>{label}</div>
      <div style={{ fontSize: '1.5rem', fontWeight: 800, color: color || 'var(--text-primary)', lineHeight: 1.1 }}>{value}</div>
    </div>
  );
}

const emptyPeriodForm = { name: '', cycle_year: '', counts_from: '', cutoff_on: '' };

export default function Clearance() {
  const toast = useToast();

  const [periods, setPeriods] = useState([]);
  const [periodId, setPeriodId] = useState('');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);

  const [rank, setRank] = useState('');
  const [department, setDepartment] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [departments, setDepartments] = useState([]);

  const [periodForm, setPeriodForm] = useState(emptyPeriodForm);
  const [periodOpen, setPeriodOpen] = useState(false);
  const [periodError, setPeriodError] = useState('');
  const [savingPeriod, setSavingPeriod] = useState(false);

  const [overrideRow, setOverrideRow] = useState(null);
  const [overrideStatus, setOverrideStatus] = useState('cleared');
  const [overrideReason, setOverrideReason] = useState('');
  const [overrideError, setOverrideError] = useState('');
  const [savingOverride, setSavingOverride] = useState(false);

  useEffect(() => { document.title = 'Research Clearance | EVSU RMEIMS'; }, []);
  useEffect(() => {
    authApi.departments().then(r => setDepartments(r.data)).catch(() => {});
  }, []);

  const fetchPeriods = useCallback(() => (
    clearanceApi.periods()
      .then(r => {
        setPeriods(r.data || []);
        // Default to the open period, else the most recent one.
        setPeriodId(prev => prev || String(r.data?.find(p => p.is_open)?.id || r.data?.[0]?.id || ''));
      })
      .catch(e => setError(e.response?.data?.error || 'Failed to load clearance periods.'))
  ), []);

  useEffect(() => { fetchPeriods(); }, [fetchPeriods]);

  const toastRef = useRef(toast);
  toastRef.current = toast;
  const fetchRoster = useCallback(({ background = false } = {}) => {
    if (!periodId) { setData(null); setLoading(false); return; }
    if (!background) { setLoading(true); setError(''); }
    const params = {};
    if (rank) params.rank = rank;
    if (department) params.department = department;

    clearanceApi.roster(periodId, params)
      .then(r => setData(r.data))
      .catch(e => {
        // A refresh after a save keeps the rows on screen and reports the failure.
        if (background) reportRefreshError(toastRef.current, e);
        else setError(e.response?.data?.error || 'Failed to load the clearance roster.');
      })
      .finally(() => setLoading(false));
  }, [periodId, rank, department]);

  useEffect(() => { fetchRoster(); }, [fetchRoster]);

  const rows = useMemo(() => {
    const all = data?.rows || [];
    if (!statusFilter) return all;
    if (statusFilter === 'overridden') return all.filter(r => r.override_status);
    return all.filter(r => r.effective_status === statusFilter);
  }, [data, statusFilter]);

  const period = data?.period;
  const summary = data?.summary;

  const handleRun = async () => {
    setRunning(true);
    setError('');
    try {
      const r = await clearanceApi.run(periodId);
      toast.success(r.data.message);
      fetchRoster({ background: true });
      fetchPeriods();
    } catch (e) {
      setError(e.response?.data?.error || 'Failed to run the clearance period.');
    } finally {
      setRunning(false);
    }
  };

  const handleCreatePeriod = async (e) => {
    e.preventDefault();
    setSavingPeriod(true);
    setPeriodError('');
    try {
      const payload = {
        name: periodForm.name.trim(),
        cutoff_on: periodForm.cutoff_on,
      };
      if (periodForm.counts_from) payload.counts_from = periodForm.counts_from;
      if (periodForm.cycle_year)  payload.cycle_year  = Number(periodForm.cycle_year);

      const r = await clearanceApi.createPeriod(payload);
      toast.success('Clearance period created.');
      setPeriodOpen(false);
      setPeriodForm(emptyPeriodForm);
      await fetchPeriods();
      setPeriodId(String(r.data.period.id));
    } catch (e) {
      setPeriodError(e.response?.data?.error || 'Failed to create the clearance period.');
    } finally {
      setSavingPeriod(false);
    }
  };

  const openOverride = (row) => {
    setOverrideRow(row);
    setOverrideStatus(row.override_status || (row.status === 'cleared' ? 'not_cleared' : 'cleared'));
    setOverrideReason(row.override_reason || '');
    setOverrideError('');
  };

  const submitOverride = async (lift = false) => {
    setSavingOverride(true);
    setOverrideError('');
    try {
      await clearanceApi.override(periodId, overrideRow.faculty_id, {
        status: lift ? null : overrideStatus,
        reason: lift ? '' : overrideReason,
      });
      toast.success(lift ? 'Override lifted.' : 'Verdict overridden.');
      setOverrideRow(null);
      fetchRoster({ background: true });
    } catch (e) {
      setOverrideError(e.response?.data?.error || 'Failed to save the override.');
    } finally {
      setSavingOverride(false);
    }
  };

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Research Clearance</h1>
          <p className="content__subtitle">
            Clears faculty against output already recorded in the system by the period's cutoff,
            using each rank's threshold from Research Requirements. Nothing is re-submitted here.
          </p>
        </div>
        <div className="content__actions">
          <button className="btn btn--ghost" onClick={() => setPeriodOpen(true)}>
            <i className="fas fa-plus" /> New Period
          </button>
          <button className="btn btn--primary" onClick={handleRun} disabled={running || !periodId}>
            {running
              ? <><i className="fas fa-spinner fa-spin" /> Running…</>
              : <><i className="fas fa-stamp" /> Run Clearance</>}
          </button>
        </div>
      </div>

      <FlashMessage type="danger" message={error} onClose={() => setError('')} />

      {periods.length === 0 && !loading ? (
        <div className="card" style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
          <i className="fas fa-stamp" style={{ fontSize: '2rem', display: 'block', marginBottom: 12, opacity: 0.3 }} />
          No clearance period yet. Create one — for example <strong>June 2026 Clearance</strong> with a
          cutoff of 2026-06-30 — and every publication recorded on or before that date will count.
        </div>
      ) : (
        <>
          {/* Period + filters */}
          <div className="cluster" style={{ gap: 12, marginBottom: 16 }}>
            <div className="cluster__grow" style={{ flexBasis: '16rem', maxWidth: '22rem' }}>
              <select className="form-input" value={periodId} onChange={e => setPeriodId(e.target.value)}>
                {periods.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.name}{p.is_open ? '' : ' (closed)'}
                  </option>
                ))}
              </select>
            </div>
            <div className="cluster__grow" style={{ flexBasis: '12rem', maxWidth: '18rem' }}>
              <select className="form-input" value={rank} onChange={e => setRank(e.target.value)}>
                <option value="">All Ranks</option>
                {ACADEMIC_RANKS.map(r => <option key={r} value={r}>{r}</option>)}
              </select>
            </div>
            <div className="cluster__grow" style={{ flexBasis: '12rem', maxWidth: '18rem' }}>
              <select className="form-input" value={department} onChange={e => setDepartment(e.target.value)}>
                <option value="">All Departments</option>
                {departments.map(d => <option key={d.id} value={d.name}>{d.name}</option>)}
              </select>
            </div>
            <div className="cluster__grow" style={{ flexBasis: '10rem', maxWidth: '14rem' }}>
              <select className="form-input" value={statusFilter} onChange={e => setStatusFilter(e.target.value)}>
                <option value="">All Statuses</option>
                <option value="cleared">Cleared</option>
                <option value="not_cleared">Not Cleared</option>
                <option value="overridden">Overridden</option>
              </select>
            </div>
          </div>

          {period && (
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', marginBottom: 12 }}>
              <i className="fas fa-calendar-day" style={{ marginRight: 8, color: 'var(--text-muted)' }} />
              Counting output <strong>recorded</strong>
              {period.counts_from ? <> between <strong>{fmtDate(period.counts_from)}</strong> and </> : <> on or before </>}
              <strong>{fmtDate(period.cutoff_on)}</strong>, against each rank's {period.cycle_year} threshold.
            </p>
          )}

          {summary && (
            <div className="cluster" style={{ gap: 12, marginBottom: 20 }}>
              <SummaryTile label="Faculty" value={summary.total} />
              <SummaryTile label="Cleared" value={summary.cleared} color="var(--color-success)" />
              <SummaryTile label="Not Cleared" value={summary.not_cleared} color="var(--color-danger)" />
              <SummaryTile label="Overridden" value={summary.overridden} color="var(--color-warning)" />
              <SummaryTile label="On Record" value={summary.recorded} />
            </div>
          )}

          <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <div className="table-scroll">
              <table className="table" style={{ minWidth: 1040 }}>
                <thead>
                  <tr>
                    <th style={{ paddingLeft: 24 }}>Name</th>
                    <th>Rank</th>
                    <th>Department</th>
                    <th>Proposals</th>
                    <th>Publications</th>
                    <th>Completed Papers</th>
                    <th>Status</th>
                    <th style={{ paddingRight: 24 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={8} style={{ padding: 40, textAlign: 'center' }}>
                        <div className="spinner spinner--md" style={{ margin: '0 auto' }} />
                      </td>
                    </tr>
                  ) : rows.length === 0 ? (
                    <tr>
                      <td colSpan={8} style={{ padding: 48, textAlign: 'center', color: 'var(--text-muted)' }}>
                        No faculty match the selected filters.
                      </td>
                    </tr>
                  ) : rows.map(r => (
                    <tr key={r.faculty_id}>
                      <td style={{ paddingLeft: 24, fontWeight: 500, color: 'var(--text-primary)' }}>{r.name}</td>
                      <td style={{ color: 'var(--text-secondary)' }}>{r.academic_rank || '—'}</td>
                      <td style={{ color: 'var(--text-secondary)' }}>{r.department || '—'}</td>
                      <td><RatioCell actual={r.actual_proposals} required={r.min_proposals} /></td>
                      <td><RatioCell actual={r.actual_publications} required={r.min_publications} /></td>
                      <td><RatioCell actual={r.actual_completed} required={r.min_completed_papers} /></td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                          <StatusBadge status={r.effective_status} />
                          {r.override_status && (
                            <span
                              title={r.override_reason || ''}
                              style={{ fontSize: 'var(--text-xs)', color: 'var(--color-warning)', fontWeight: 600 }}
                            >
                              <i className="fas fa-user-pen" style={{ marginRight: 4 }} />
                              Overridden (system said {r.status === 'cleared' ? 'cleared' : 'not cleared'})
                            </span>
                          )}
                          {!r.recorded_status && (
                            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Not yet run</span>
                          )}
                          {r.stale && (
                            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--color-warning)' }}>
                              <i className="fas fa-rotate" style={{ marginRight: 4 }} />
                              Changed since last run
                            </span>
                          )}
                        </div>
                      </td>
                      <td style={{ paddingRight: 24 }}>
                        <button
                          className="btn btn--ghost btn--sm"
                          onClick={() => openOverride(r)}
                          disabled={!r.recorded_status}
                          title={r.recorded_status ? 'Override this verdict' : 'Run the period first'}
                        >
                          <i className="fas fa-user-pen" /> Override
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* ── New period ── */}
      <Modal
        open={periodOpen}
        onClose={() => setPeriodOpen(false)}
        title="New Clearance Period"
        size="md"
        footer={(
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setPeriodOpen(false)}>Cancel</button>
            <button type="submit" form="clearance-period-form" className="btn btn--primary" disabled={savingPeriod}>
              {savingPeriod ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : 'Create Period'}
            </button>
          </>
        )}
      >
        <form id="clearance-period-form" onSubmit={handleCreatePeriod}>
          <FlashMessage type="danger" message={periodError} onClose={() => setPeriodError('')} />

          <div className="form-group">
            <label className="form-label">Period Name *</label>
            <input
              className="form-input"
              value={periodForm.name}
              onChange={e => setPeriodForm(f => ({ ...f, name: e.target.value }))}
              placeholder="June 2026 Clearance"
              required
            />
          </div>

          <div className="form-row">
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Counts From</label>
              <input
                type="date"
                className="form-input"
                value={periodForm.counts_from}
                onChange={e => setPeriodForm(f => ({ ...f, counts_from: e.target.value }))}
              />
              <span className="form-hint">Leave blank to count everything on record by the cutoff.</span>
            </div>
            <div className="form-group" style={{ flex: 1 }}>
              <label className="form-label">Cutoff *</label>
              <input
                type="date"
                className="form-input"
                value={periodForm.cutoff_on}
                onChange={e => setPeriodForm(f => ({ ...f, cutoff_on: e.target.value }))}
                required
              />
              <span className="form-hint">Output must be recorded on or before this date.</span>
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Cycle Year</label>
            <select
              className="form-input"
              value={periodForm.cycle_year ?? ''}
              onChange={e => setPeriodForm(f => ({ ...f, cycle_year: e.target.value }))}
              style={{ width: 240 }}
            >
              <option value="">Same as the cutoff's year</option>
              {cycleYearOptions(periodForm.cycle_year).map(y => <option key={y} value={String(y)}>{y}</option>)}
            </select>
          </div>
        </form>
      </Modal>

      {/* ── Override ── */}
      <Modal
        open={!!overrideRow}
        onClose={() => setOverrideRow(null)}
        title={overrideRow ? `Override — ${overrideRow.name}` : 'Override'}
        size="md"
        footer={(
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setOverrideRow(null)}>Cancel</button>
            {overrideRow?.override_status && (
              <button type="button" className="btn btn--ghost" onClick={() => submitOverride(true)} disabled={savingOverride}>
                Lift Override
              </button>
            )}
            <button type="button" className="btn btn--primary" onClick={() => submitOverride(false)} disabled={savingOverride}>
              {savingOverride ? <><i className="fas fa-spinner fa-spin" /> Saving…</> : 'Save Override'}
            </button>
          </>
        )}
      >
        <FlashMessage type="danger" message={overrideError} onClose={() => setOverrideError('')} />
        {overrideRow && (
          <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', marginBottom: 16 }}>
            The thresholds say <strong>{overrideRow.status === 'cleared' ? 'cleared' : 'not cleared'}</strong>.
            An override is kept alongside that, never in place of it, so the record shows both.
          </p>
        )}

        <div className="form-group">
          <label className="form-label">Verdict</label>
          <select className="form-input" value={overrideStatus} onChange={e => setOverrideStatus(e.target.value)}>
            <option value="cleared">Cleared</option>
            <option value="not_cleared">Not Cleared</option>
          </select>
        </div>

        <div className="form-group">
          <label className="form-label">Reason *</label>
          <textarea
            className="form-input"
            rows={3}
            value={overrideReason}
            onChange={e => setOverrideReason(e.target.value)}
            placeholder="Why this differs from the computed verdict."
          />
        </div>
      </Modal>
    </div>
  );
}
