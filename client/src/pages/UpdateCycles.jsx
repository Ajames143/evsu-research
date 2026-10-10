import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useFetch } from '../hooks/useFetch.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import { updateCyclesApi } from '../api/updateCyclesApi';
import Modal from '../components/ui/Modal.jsx';
import FlashMessage from '../components/ui/FlashMessage.jsx';
import Pagination from '../components/ui/Pagination.jsx';
import { SkeletonTable } from '../components/ui/Skeleton.jsx';
import { formatDate, rowNumber } from '../utils/helpers.js';
import { useConfirm } from '../components/ui/ConfirmDialog.jsx';
import LoadError from '../components/ui/LoadError.jsx';

/**
 * Update Cycles — ORME's side of the Faculty Update Cycle.
 *
 * The ORME Head opens one cycle per reporting period (faculty are notified)
 * and closes it when the period is over. The roster shows who has updated,
 * who has not, and who is past the due date. ORME Staff read the roster.
 */
const STATUS_FILTERS = [
  { key: '',            label: 'All' },
  { key: 'updated',     label: 'Updated' },
  { key: 'not_updated', label: 'Pending (on time)' },
  { key: 'overdue',     label: 'Overdue' },
];

const STATUS_BADGES = {
  updated:     { cls: 'badge--success', label: 'Updated' },
  not_updated: { cls: 'badge--info',    label: 'Pending' },
  overdue:     { cls: 'badge--danger',  label: 'Overdue' },
};

const EMPTY_FORM = { period_id: '', name: '', opens_on: '', due_on: '' };

export default function UpdateCycles() {
  const confirm = useConfirm();
  const { user } = useAuth();
  const isHead = user?.role === 'admin';

  const { data: cycleData, loading: cyclesLoading, error: cyclesError, refetch: refetchCycles } = useFetch('/update-cycles');
  const cycles = cycleData?.data || [];
  const { data: periodData } = useFetch(isHead ? '/reporting-periods' : null);
  const periods = periodData?.data || [];

  // Picking a period fills in its name and dates; the due date defaults to the period's end.
  const pickPeriod = (e) => {
    const period = periods.find(p => String(p.id) === e.target.value);
    setForm(f => (period
      ? { ...f, period_id: String(period.id), name: period.name, opens_on: period.starts_on, due_on: period.ends_on }
      : { ...f, period_id: '' }));
  };

  const [cycleId, setCycleId] = useState(null);
  const [status, setStatus]   = useState('');
  const [search, setSearch]   = useState('');
  const [query, setQuery]     = useState('');
  const [page, setPage]       = useState(1);
  const [flash, setFlash]     = useState(null);

  // Default to the newest cycle once the list arrives.
  useEffect(() => {
    if (!cycleId && cycles.length) setCycleId(cycles[0].id);
  }, [cycles, cycleId]);
  useEffect(() => { setPage(1); }, [cycleId, status, query]);
  useEffect(() => { document.title = 'Update Cycles | EVSU RMEIMS'; }, []);

  const { data: roster, loading: rosterLoading, error: rosterError, refetch: refetchRoster } = useFetch(
    cycleId ? `/update-cycles/${cycleId}/roster` : null,
    { status: status || undefined, search: query || undefined, page }
  );

  const selected = cycles.find(c => c.id === cycleId);
  const hasUnclosed = cycles.some(c => !c.closed_at);

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const upd = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const openCycle = async () => {
    setSaving(true);
    try {
      const { data: res } = await updateCyclesApi.create(form);
      setFlash({ type: 'success', msg: 'Update cycle opened. Faculty have been notified.' });
      setFormOpen(false);
      setForm(EMPTY_FORM);
      setCycleId(res.id);
      refetchCycles();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to open the cycle.' });
    } finally { setSaving(false); }
  };

  const closeCycle = async () => {
    if (!selected || !(await confirm({ title: `Close ${selected.name}?`, message: 'Faculty will no longer be able to submit their updates for this cycle.', confirmText: 'Close Cycle', icon: 'fa-lock' }))) return;
    try {
      await updateCyclesApi.close(selected.id);
      setFlash({ type: 'success', msg: 'Update cycle closed.' });
      refetchCycles();
      refetchRoster();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to close the cycle.' });
    }
  };

  const counts = roster?.counts;
  const rows = roster?.data || [];

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Update Cycles</h1>
          <p className="content__subtitle">
            Collect each period's research update from every faculty member and see who has not responded.
          </p>
        </div>
        {isHead && (
          <div className="content__actions">
            <button className="btn btn--primary" onClick={() => setFormOpen(true)} disabled={hasUnclosed}
                    title={hasUnclosed ? 'Close the current cycle before opening another' : undefined}>
              <i className="fas fa-plus" /> Open cycle
            </button>
          </div>
        )}
      </div>

      {flash && <FlashMessage type={flash.type} message={flash.msg} onClose={() => setFlash(null)} />}
      {cyclesLoading && <SkeletonTable />}
      {cyclesError && <LoadError message={cyclesError} onRetry={refetchCycles} />}

      {!cyclesLoading && !cyclesError && cycles.length === 0 && (
        <div className="card">
          <div className="empty-state">
            <i className="fas fa-calendar-plus empty-state__icon" />
            <h3 className="empty-state__title">No update cycle yet</h3>
            <p className="empty-state__body">
              {isHead ? 'Open a cycle, e.g. "Semester 1, AY 2026-2027", to ask faculty for their research update.'
                      : 'The ORME Head has not opened an update cycle yet.'}
            </p>
          </div>
        </div>
      )}

      {cycles.length > 0 && (
        <>
          <div className="cluster" style={{ gap: 'var(--space-3)', marginBottom: 'var(--space-4)', alignItems: 'center' }}>
            <select className="form-select" aria-label="Update cycle" value={cycleId || ''}
                    onChange={e => setCycleId(Number(e.target.value))} style={{ maxWidth: '22rem' }}>
              {cycles.map(c => (
                <option key={c.id} value={c.id}>{c.name}{c.closed_at ? ' (closed)' : ''}</option>
              ))}
            </select>
            {selected && (
              <span style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                Opens {formatDate(selected.opens_on)} · Due {formatDate(selected.due_on)}
                {selected.closed_at && ` · Closed ${formatDate(selected.closed_at)}`}
              </span>
            )}
            {isHead && selected && !selected.closed_at && (
              <button className="btn btn--ghost btn--sm" onClick={closeCycle}>
                <i className="fas fa-lock" /> Close cycle
              </button>
            )}
          </div>

          <div className="filter-chips" style={{ marginBottom: 'var(--space-4)' }}>
            {STATUS_FILTERS.map(f => {
              const count = f.key ? counts?.[f.key] : counts?.total;
              return (
                <button key={f.key} className={`filter-chip${status === f.key ? ' filter-chip--active' : ''}`}
                        onClick={() => setStatus(f.key)}>
                  {f.label}
                  {count > 0 && <span className="filter-chip__count">{count}</span>}
                </button>
              );
            })}
          </div>

          <form className="cluster" style={{ gap: 'var(--space-3)', marginBottom: 'var(--space-4)' }}
                onSubmit={e => { e.preventDefault(); setQuery(search.trim()); }}>
            <input className="form-input" placeholder="Search faculty or department…" value={search}
                   onChange={e => setSearch(e.target.value)} style={{ maxWidth: '20rem' }} />
            <button type="submit" className="btn btn--ghost"><i className="fas fa-search" /> Search</button>
          </form>

          {rosterLoading && <SkeletonTable />}
          {rosterError && <div className="alert alert--danger">{rosterError}</div>}

          {!rosterLoading && !rosterError && (
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <div className="table-scroll">
                <table className="table" style={{ minWidth: 820 }}>
                  <thead>
                    <tr>
                      <th className="table__rownum" style={{ paddingLeft: 24 }}>#</th>
                      <th>Faculty</th>
                      <th>Rank</th>
                      <th>Status</th>
                      <th style={{ textAlign: 'right' }}>Records updated</th>
                      <th style={{ paddingRight: 24 }}>Last confirmed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 ? (
                      <tr><td colSpan={6} style={{ textAlign: 'center', padding: 'var(--space-6)', color: 'var(--text-muted)' }}>
                        No faculty match this filter.
                      </td></tr>
                    ) : rows.map((r, i) => (
                      <tr key={r.faculty_id}>
                        <td className="table__rownum" style={{ paddingLeft: 24 }}>{rowNumber(i, roster.meta)}</td>
                        <td style={{ fontWeight: 600 }}>
                          <Link to={`/faculty/${r.faculty_id}`} style={{ color: 'var(--text-primary)' }}>
                            {r.first_name} {r.last_name}
                          </Link>
                          <span style={{ display: 'block', fontSize: 'var(--text-xs)', color: 'var(--text-muted)', fontWeight: 400 }}>
                            {r.department}
                          </span>
                        </td>
                        <td style={{ fontSize: 'var(--text-sm)' }}>{r.academic_rank || '—'}</td>
                        <td>
                          <span className={`badge badge--sm ${STATUS_BADGES[r.status].cls}`}>{STATUS_BADGES[r.status].label}</span>
                          {r.note && <span className="form-hint" style={{ display: 'block' }} title={r.note}>Note: {r.note}</span>}
                        </td>
                        <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>
                          {r.submitted_at ? r.updated_records : '—'}
                        </td>
                        <td style={{ paddingRight: 24, fontSize: 'var(--text-sm)', whiteSpace: 'nowrap' }}>
                          {r.last_confirmed_at ? formatDate(r.last_confirmed_at) : 'Never'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <Pagination meta={roster?.meta} onPageChange={setPage} />
        </>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title="Open an update cycle"
        footer={<>
          <button className="btn btn--ghost" onClick={() => setFormOpen(false)}>Cancel</button>
          <button className="btn btn--primary" onClick={openCycle}
                  disabled={saving || !form.name.trim() || !form.opens_on || !form.due_on}>
            {saving ? <><i className="fas fa-spinner fa-spin" /> Opening…</> : 'Open cycle'}
          </button>
        </>}
      >
        {periods.length > 0 && (
          <div className="form-group">
            <label className="form-label">Reporting period</label>
            <select className="form-input" value={form.period_id} onChange={pickPeriod}>
              <option value="">Choose a period, or enter the details below</option>
              {periods.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
        )}
        <div className="form-group">
          <label className="form-label">Name <span className="required">*</span></label>
          <input className="form-input" value={form.name} onChange={upd('name')} maxLength={100}
                 placeholder="Semester 1, AY 2026-2027" />
        </div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Opens <span className="required">*</span></label>
            <input type="date" className="form-input" value={form.opens_on} onChange={upd('opens_on')} />
          </div>
          <div className="form-group">
            <label className="form-label">Due <span className="required">*</span></label>
            <input type="date" className="form-input" value={form.due_on} onChange={upd('due_on')} />
          </div>
        </div>
        <span className="form-hint">
          Every faculty member is notified when the cycle opens. Only one cycle can be open at a time.
        </span>
      </Modal>
    </div>
  );
}
