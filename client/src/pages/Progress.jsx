import { useState, useMemo } from 'react';
import { useFetch }      from '../hooks/useFetch.js';
import { progressApi } from '../api/progressApi';
import { formatDate }    from '../utils/helpers.js';
import FlashMessage      from '../components/ui/FlashMessage.jsx';
import { ProgressSkeleton } from '../components/ui/Skeleton.jsx';
import { useAuth }       from '../contexts/AuthContext.jsx';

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

/** SVG circular progress ring */
function Ring({ pct, size = 72, stroke = 6 }) {
  const r  = (size - stroke) / 2;
  const c  = 2 * Math.PI * r;
  const fill = c - (pct / 100) * c;
  const color = pctColor(pct);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ flexShrink: 0 }}>
      <circle cx={size / 2} cy={size / 2} r={r}
        fill="none" stroke="var(--border-color-subtle)" strokeWidth={stroke} />
      <circle cx={size / 2} cy={size / 2} r={r}
        fill="none" stroke={color} strokeWidth={stroke}
        strokeDasharray={c} strokeDashoffset={fill}
        strokeLinecap="round"
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{ transition: 'stroke-dashoffset 0.6s ease-out' }}
      />
      <text x="50%" y="50%" textAnchor="middle" dominantBaseline="central"
        fill={color}
        style={{ fontSize: size * 0.22, fontWeight: 700, fontFamily: 'var(--font-heading)' }}>
        {pct}%
      </text>
    </svg>
  );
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

/* ── individual progress card ─────────────────────────────────────────── */
function UpdateCard({ u }) {
  const [expanded, setExpanded] = useState(false);
  const { text, cls } = pctLabel(u.percentage);

  return (
    <div
      className="progress-update-card card--hover"
      style={{ '--ring-color': pctColor(u.percentage) }}
    >
      <div className="progress-update-card__inner">
        {/* Ring */}
        <Ring pct={u.percentage} />

        {/* Main content */}
        <div className="progress-update-card__content">
          <div className="progress-update-card__top">
            <div>
              <p className="progress-update-card__title">
                <i className="fas fa-file-alt" style={{ marginRight: 6, opacity: 0.7 }} />
                {u.proposal_title}
              </p>
              <p className="progress-update-card__meta">
                <i className="fas fa-calendar-alt" style={{ marginRight: 4 }} />
                {formatDate(u.created_at)}
              </p>
            </div>
            <span className={`badge ${cls}`}>{text}</span>
          </div>

          {/* Progress bar */}
          <div className="progress-update-card__bar-wrap">
            <div
              className="progress-update-card__bar-fill"
              style={{
                width: `${u.percentage}%`,
                background: pctColor(u.percentage),
              }}
            />
          </div>

          {/* What was done */}
          <div className="progress-update-card__done">
            <i className="fas fa-check-circle progress-update-card__done-icon" />
            <span>{u.milestone}</span>
          </div>

          {/* Remarks (toggle) */}
          {u.remarks && (
            <div>
              <button
                className="progress-update-card__toggle"
                onClick={() => setExpanded(e => !e)}
              >
                <i className={`fas fa-chevron-${expanded ? 'up' : 'down'}`} />
                {expanded ? 'Hide details' : 'View details'}
              </button>
              {expanded && (
                <p className="progress-update-card__remarks">{u.remarks}</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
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

  const { data: progressData, loading, error, refetch } = useFetch('/progress');
  const { data: proposalData } = useFetch('/proposals?per_page=200');
  const proposals = proposalData?.data || [];
  const updates   = progressData?.data || [];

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

  /* Derived stats */
  const stats = useMemo(() => {
    const total    = updates.length;
    const complete = updates.filter(u => u.percentage === 100).length;
    const avgPct   = total ? Math.round(updates.reduce((s, u) => s + u.percentage, 0) / total) : 0;
    const inProg   = updates.filter(u => u.percentage > 0 && u.percentage < 100).length;
    return { total, complete, avgPct, inProg };
  }, [updates]);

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
          <StatCard icon="fa-check-double"  label="Completed"       value={stats.complete} color="var(--color-success)"   />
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
              <select
                id="progress-proposal"
                className="form-select"
                value={form.proposal_id}
                onChange={upd('proposal_id')}
                required
              >
                <option value="">— Select a proposal —</option>
                {proposals.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.title} {p.status ? `(${p.status.replace('_', ' ')})` : ''}
                  </option>
                ))}
              </select>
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
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
                {filtered.map(u => <UpdateCard key={u.id} u={u} />)}
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}
