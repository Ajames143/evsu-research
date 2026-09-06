import { useState, useEffect, useCallback, useMemo } from 'react';
import api              from '../api/axios.js';
import { progressApi } from '../api/progressApi';
import { formatDate }    from '../utils/helpers.js';
import FlashMessage      from '../components/ui/FlashMessage.jsx';
import { ProgressSkeleton } from '../components/ui/Skeleton.jsx';
import { useAuth }       from '../contexts/AuthContext.jsx';
import ProposalComboBox  from '../components/ui/ProposalComboBox.jsx';

/* ── helpers ──────────────────────────────────────────────────────────── */
function pctColor(p) {
  if (p === 100) return 'var(--color-success)';
  if (p >= 75)   return '#4A7FA0';          /* info-blue  */
  if (p >= 40)   return 'var(--color-accent)';   /* amber      */
  return 'var(--color-danger)';              /* red / low  */
}

function pctLabel(p) {
  if (p === 100) return { text: 'Complete',    cls: 'badge--success' };
  if (p >= 75)   return { text: 'Near done',   cls: 'badge--info'    };
  if (p >= 40)   return { text: 'In progress', cls: 'badge--warning' };
  return           { text: 'Early stage',   cls: 'badge--danger'  };
}



/* ── stat card ────────────────────────────────────────────────────────── */
function StatCard({ icon, label, value, color }) {
  return (
    <div className="progress-stat-card" style={{ '--stat-color': color }}>
      <div className="progress-stat-card__icon">
        <i className={`fas ${icon}`} />
      </div>
      <div className="progress-stat-card__body">
        <div className="progress-stat-card__value">{value}</div>
        <div className="progress-stat-card__label">{label}</div>
      </div>
    </div>
  );
}

/* ── Table row for a single progress update ──────────────────────────── */
function UpdateRow({ u }) {
  const [expanded, setExpanded] = useState(false);
  const { text, cls } = pctLabel(u.percentage);
  const color = pctColor(u.percentage);

  return (
    <>
      <tr
        onClick={() => u.remarks && setExpanded(e => !e)}
        style={{ cursor: u.remarks ? 'pointer' : 'default' }}
        title={u.remarks ? (expanded ? 'Click to hide remarks' : 'Click to view remarks') : undefined}
      >
        {/* Expand chevron */}
        <td style={{ width: 34, textAlign: 'center', color: '#9CA3AF' }}>
          {u.remarks
            ? <i className={`fas fa-chevron-${expanded ? 'down' : 'right'}`} style={{ fontSize: '0.7rem' }} />
            : <i className="fas fa-minus" style={{ fontSize: '0.6rem', opacity: 0.3 }} />}
        </td>

        {/* Proposal title */}
        <td style={{ minWidth: 200, maxWidth: 340 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <i className="fas fa-file-alt" style={{ color: 'var(--color-primary)', opacity: 0.7, flexShrink: 0 }} />
            <span style={{ fontWeight: 600, color: '#111827', lineHeight: 1.35 }}>
              {u.proposal_title}
            </span>
          </div>
        </td>

        {/* Milestone — the icon tracks the same percentage-derived color as
            the progress bar and status badge, so it stops reading as "done"
            for milestones that are 10% along */}
        <td style={{ minWidth: 180, color: '#374151' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <i
              className={`fas ${u.percentage === 100 ? 'fa-check-circle' : 'fa-circle-notch'}`}
              style={{ color, fontSize: '0.8rem', flexShrink: 0 }}
            />
            <span style={{ fontSize: '0.875rem' }}>{u.milestone}</span>
          </div>
        </td>

        {/* Progress bar + % */}
        <td style={{ width: 160 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ flex: 1, height: 6, borderRadius: 999, background: 'var(--border-color-subtle)', overflow: 'hidden' }}>
              <div style={{
                width: `${u.percentage}%`,
                height: '100%',
                background: color,
                borderRadius: 999,
                transition: 'width 0.6s ease-out',
              }} />
            </div>
            <span style={{ fontSize: '0.78rem', fontWeight: 700, color, minWidth: 34, textAlign: 'right' }}>
              {u.percentage}%
            </span>
          </div>
        </td>

        {/* Status badge */}
        <td style={{ width: 120 }}>
          <span className={`badge ${cls}`}>{text}</span>
        </td>

        {/* Date */}
        <td style={{ width: 120, fontSize: '0.8rem', color: '#6B7280', whiteSpace: 'nowrap' }}>
          <i className="fas fa-calendar-alt" style={{ marginRight: 5, opacity: 0.6 }} />
          {formatDate(u.created_at)}
        </td>
      </tr>

      {/* Expanded remarks row */}
      {expanded && u.remarks && (
        <tr style={{ background: '#FAFAFA' }}>
          <td />
          <td colSpan={5} style={{ paddingTop: 0, paddingBottom: 'var(--space-3)' }}>
            <div style={{
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-color-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: 'var(--space-3) var(--space-4)',
              fontSize: '0.875rem',
              color: '#374151',
              lineHeight: 1.6,
            }}>
              <i className="fas fa-comment-dots" style={{ color: 'var(--color-primary)', marginRight: 8 }} />
              {u.remarks}
            </div>
          </td>
        </tr>
      )}
    </>
  );
}

/* ── main page ────────────────────────────────────────────────────────── */
export default function Progress() {
  const { user } = useAuth();
  const canWrite = ['admin', 'coordinator', 'faculty'].includes(user?.role);

  const [flash,    setFlash]    = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setF]  = useState({ proposal_id: '', milestone: '', percentage: '', remarks: '' });
  const [saving, setSaving]     = useState(false);
  const [filter, setFilter]     = useState('all'); // all | complete | in-progress | early

  /* ── Fetch ALL progress pages ─────────────────────────────────────── */
  const [updates,     setUpdates]     = useState([]);
  const [serverTotal, setServerTotal] = useState(0);
  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState(null);

  const fetchAllProgress = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      let page = 1;
      let all  = [];
      let lastPage = 1;
      do {
        const res = await api.get('/progress', { params: { page, per_page: 100 } });
        const { data, meta } = res.data;
        all      = all.concat(data);
        lastPage = meta?.last_page ?? 1;
        page    += 1;
      } while (page <= lastPage);
      setUpdates(all);
      setServerTotal(all.length); // equals meta.total once fully loaded
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load progress data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAllProgress(); }, [fetchAllProgress]);

  /* Alias so submit handler can call refetch() as before */
  const refetch = fetchAllProgress;

  // ProposalComboBox fetches server-side with search so there is no row cap.

  const upd = (k) => (e) => setF(f => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await progressApi.add(form);
      setFlash({ type: 'success', msg: 'Progress update saved.' });
      setShowForm(false);
      setF({ proposal_id: '', milestone: '', percentage: '', remarks: '' });
      refetch();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to save.' });
    } finally { setSaving(false); }
  };

  /* Derived stats — total comes from server truth, not page-1 slice */
  const stats = useMemo(() => {
    const total    = serverTotal;
    const complete = updates.filter(u => u.percentage === 100).length;
    const avgPct   = updates.length ? Math.round(updates.reduce((s, u) => s + u.percentage, 0) / updates.length) : 0;
    const inProg   = updates.filter(u => u.percentage > 0 && u.percentage < 100).length;
    return { total, complete, avgPct, inProg };
  }, [updates, serverTotal]);

  /* Filtered list */
  const filtered = useMemo(() => {
    if (filter === 'complete')    return updates.filter(u => u.percentage === 100);
    if (filter === 'in-progress') return updates.filter(u => u.percentage >= 40 && u.percentage < 100);
    if (filter === 'early')       return updates.filter(u => u.percentage < 40);
    return updates;
  }, [updates, filter]);

  const FILTERS = [
    { key: 'all',         label: 'All',          icon: 'fa-list' },
    { key: 'complete',    label: 'Complete',      icon: 'fa-check-circle' },
    { key: 'in-progress', label: 'In Progress',   icon: 'fa-spinner' },
    { key: 'early',       label: 'Early Stage',   icon: 'fa-seedling' },
  ];

  return (
    <div className="content animate-in">
      {/* ── Page header ──────────────────────────────────────────────── */}
      <div className="content__header">
        <div>
          <h1 className="content__title">Progress Updates</h1>
          <p className="content__subtitle">Track milestone progress across research proposals.</p>
        </div>
        {canWrite && (
          <div className="content__actions">
            <button
              className={`btn ${showForm ? 'btn--ghost' : 'btn--primary'}`}
              onClick={() => setShowForm(s => !s)}
            >
              <i className={`fas ${showForm ? 'fa-times' : 'fa-plus'}`} />
              {showForm ? 'Cancel' : 'Log Update'}
            </button>
          </div>
        )}
      </div>

      {flash && <FlashMessage type={flash.type} message={flash.msg} onClose={() => setFlash(null)} />}

      {/* ── Summary stats ─────────────────────────────────────────────── */}
      {!loading && !error && updates.length > 0 && (
        <div className="progress-stats-row">
          <StatCard icon="fa-layer-group"   label="Total Updates"   value={stats.total}    color="var(--color-secondary)" />
          <StatCard icon="fa-check-double"  label="Complete"        value={stats.complete} color="var(--color-success)"   />
          <StatCard icon="fa-tasks"         label="In Progress"     value={stats.inProg}   color="var(--color-accent)"    />
          <StatCard icon="fa-chart-pie"     label="Average Progress" value={`${stats.avgPct}%`} color="var(--color-primary)" />
        </div>
      )}

      {/* ── Add-update slide-in panel ──────────────────────────────────── */}
      {showForm && canWrite && (
        <div className="progress-form-panel">
          <div className="progress-form-panel__header">
            <span>
              <i className="fas fa-chart-line" style={{ color: 'var(--color-primary)', marginRight: 8 }} />
              New Progress Update
            </span>
            <button className="btn btn--icon btn--ghost" onClick={() => setShowForm(false)}>
              <i className="fas fa-times" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="progress-form-panel__body">
            <div className="form-group">
              <label className="form-label" htmlFor="progress-proposal">
                Proposal <span className="required">*</span>
              </label>
              <ProposalComboBox
                id="progress-proposal"
                value={form.proposal_id}
                onChange={(id) => setF(f => ({ ...f, proposal_id: id }))}
                required
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label" htmlFor="progress-milestone">
                  Milestone <span className="required">*</span>
                </label>
                <input
                  id="progress-milestone"
                  className="form-input"
                  value={form.milestone}
                  onChange={upd('milestone')}
                  required
                  placeholder="e.g. Data collection completed"
                />
              </div>
              <div className="form-group">
                <label className="form-label" htmlFor="progress-pct">
                  Completion (%) <span className="required">*</span>
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    id="progress-pct"
                    type="number"
                    className="form-input"
                    value={form.percentage}
                    onChange={upd('percentage')}
                    min={0} max={100} required
                    placeholder="0 – 100"
                    style={{ paddingRight: 'var(--space-8)' }}
                  />
                  <span style={{
                    position: 'absolute', right: 'var(--space-3)', top: '50%',
                    transform: 'translateY(-50%)', color: 'var(--text-muted)',
                    fontSize: 'var(--text-sm)', pointerEvents: 'none',
                  }}>%</span>
                </div>
                {/* mini live-preview bar */}
                {form.percentage !== '' && (
                  <div style={{ marginTop: 6, height: 4, borderRadius: 'var(--radius-full)', background: 'var(--border-color-subtle)', overflow: 'hidden' }}>
                    <div style={{
                      height: '100%',
                      width: `${Math.min(100, Math.max(0, form.percentage))}%`,
                      background: pctColor(Number(form.percentage)),
                      transition: 'width 0.3s ease',
                      borderRadius: 'var(--radius-full)',
                    }} />
                  </div>
                )}
              </div>
            </div>

            <div className="form-group">
              <label className="form-label" htmlFor="progress-remarks">Remarks</label>
              <textarea
                id="progress-remarks"
                className="form-input form-textarea"
                rows={3}
                value={form.remarks}
                onChange={upd('remarks')}
                placeholder="Optional notes or observations…"
              />
            </div>

            <div style={{ display: 'flex', gap: 'var(--space-3)' }}>
              <button type="submit" className="btn btn--primary" disabled={saving}>
                {saving
                  ? <><i className="fas fa-spinner fa-spin" /> Saving…</>
                  : <><i className="fas fa-save" /> Save Update</>}
              </button>
              <button type="button" className="btn btn--ghost" onClick={() => setShowForm(false)}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── Loading / error ─────────────────────────────────────────────── */}
      {loading && <ProgressSkeleton />}
      {error   && <div className="alert alert--danger">{error}</div>}

      {/* ── Content ─────────────────────────────────────────────────────── */}
      {!loading && !error && (
        updates.length === 0 ? (
          <div className="card">
            <div className="empty-state">
              <i className="fas fa-chart-line empty-state__icon" />
              <h3 className="empty-state__title">No progress updates yet</h3>
              <p className="empty-state__body">
                {canWrite
                  ? 'Click "Log Update" above to record your first milestone.'
                  : 'No milestones have been logged for any proposal yet.'}
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Filter chips */}
            <div className="filter-chips" style={{ marginBottom: 'var(--space-5)' }}>
              {FILTERS.map(f => (
                <button
                  key={f.key}
                  className={`filter-chip${filter === f.key ? ' filter-chip--active' : ''}`}
                  onClick={() => setFilter(f.key)}
                >
                  <i className={`fas ${f.icon}`} />
                  {f.label}
                  {f.key === 'all' && (
                    <span className="filter-chip__count">{updates.length}</span>
                  )}
                </button>
              ))}
            </div>

            {filtered.length === 0 ? (
              <div className="card">
                <div className="empty-state" style={{ padding: 'var(--space-8) 0' }}>
                  <i className="fas fa-filter empty-state__icon" style={{ fontSize: '2rem' }} />
                  <h3 className="empty-state__title">No results for this filter</h3>
                  <p className="empty-state__body">Try a different category above.</p>
                </div>
              </div>
            ) : (
              <div className="card" style={{ padding: 0 }}>
                <div style={{ overflowX: 'auto' }}>
                  <table className="table">
                    <thead>
                      <tr>
                        <th style={{ width: 34 }} aria-label="Expand" />
                        <th>Proposal</th>
                        <th>Milestone</th>
                        <th style={{ width: 160 }}>Progress</th>
                        <th style={{ width: 120 }}>Status</th>
                        <th style={{ width: 120 }}>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map(u => <UpdateRow key={u.id} u={u} />)}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}
