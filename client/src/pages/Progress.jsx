import SummaryCard from '../components/ui/SummaryCard.jsx';
import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { progressApi } from '../api/progressApi';
import { formatDate }    from '../utils/helpers.js';
import FlashMessage      from '../components/ui/FlashMessage.jsx';
import { ProgressSkeleton } from '../components/ui/Skeleton.jsx';
import { useAuth }       from '../contexts/AuthContext.jsx';
import ProposalComboBox  from '../components/ui/ProposalComboBox.jsx';
import FilterBar         from '../components/ui/FilterBar.jsx';
import MilestoneSuggestionPicker from '../components/proposals/MilestoneSuggestionPicker.jsx';
import { useFilters }    from '../hooks/useFilters.js';
import { useFetch }      from '../hooks/useFetch.js';
import LoadError from '../components/ui/LoadError.jsx';

/**
 * Query keys this page filters on — server/domain/progressFilters.js. Each
 * selects whole projects, so a project's newest update stays its current state.
 */
const FILTER_FIELDS = {
  search: 'text',
  campus: 'list',
  college: 'list',
  department: 'list',
  cycle_year: 'value',
  quarter: 'value',
  submission_type: 'value',
};

const toOptions = (rows = []) => rows.map(r => ({ value: r.value, label: r.value, count: r.count }));

/* ── helpers ──────────────────────────────────────────────────────────── */
function pctColor(p) {
  if (p === 100) return 'var(--color-success)';
  if (p >= 75)   return 'var(--color-info)';
  if (p >= 40)   return 'var(--color-accent)';
  return 'var(--color-danger)';
}

function pctLabel(p) {
  if (p === 100) return { text: 'Complete',    cls: 'badge--success' };
  if (p >= 75)   return { text: 'Near done',   cls: 'badge--info'    };
  if (p >= 40)   return { text: 'In progress', cls: 'badge--warning' };
  return           { text: 'Early stage',   cls: 'badge--danger'  };
}

/* Which filter bucket a project falls into, keyed off its latest percentage. */
function bucketOf(pct) {
  if (pct === 100) return 'complete';
  if (pct >= 40)   return 'in-progress';
  return 'early';
}

/* ── stat card ────────────────────────────────────────────────────────── */
function StatCard({ icon, label, value }) {
  return <SummaryCard icon={icon} label={label} value={value} />;
}

/* ── One entry in a project's milestone timeline ──────────────────────── */
function TimelineEntry({ u, isLatest }) {
  return (
    <li className={`ongoing-timeline__item${isLatest ? ' ongoing-timeline__item--latest' : ''}`}>
      <span className="ongoing-timeline__marker">
        <i className={`fas ${u.percentage === 100 ? 'fa-check' : 'fa-circle'}`} />
      </span>

      <div className="ongoing-timeline__body">
        <div className="ongoing-timeline__head">
          <span className="ongoing-timeline__milestone">{u.milestone}</span>
          <span className="ongoing-timeline__pct">{u.percentage}%</span>
        </div>
        <div className="ongoing-timeline__date">
          <i className="fas fa-calendar-alt" />
          {formatDate(u.created_at)}
        </div>
        {u.remarks && <p className="ongoing-timeline__remarks">{u.remarks}</p>}
      </div>
    </li>
  );
}

/* ── One research project as a table row, with expandable history ───── */
function ProjectRow({ project, index }) {
  const [open, setOpen] = useState(false);
  const { latest, updates, researcher, percentage } = project;
  const { text, cls } = pctLabel(percentage);
  const history = updates.length - 1;

  return (
    <>
      <tr>
        <td className="table__rownum" style={{ paddingLeft: 24, paddingRight: 16 }}>{index}</td>

        <td style={{ paddingLeft: 16, paddingRight: 16, maxWidth: 320 }}>
          <Link
            to={`/research/${project.id}`}
            style={{ fontWeight: 600, color: 'var(--text-primary)', textDecoration: 'none' }}
            onMouseEnter={e => e.currentTarget.style.color = 'var(--color-primary)'}
            onMouseLeave={e => e.currentTarget.style.color = 'var(--text-primary)'}
          >
            {project.title}
          </Link>
          {researcher && (
            <div style={{ marginTop: 2, fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
              <i className="fas fa-user" /> {researcher}
            </div>
          )}
        </td>

        {/* Latest milestone — the headline fact for an ongoing project */}
        <td style={{ paddingLeft: 16, paddingRight: 16, maxWidth: 280 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <i
              className={`fas ${latest.percentage === 100 ? 'fa-flag-checkered' : 'fa-location-arrow'}`}
              style={{ color: pctColor(latest.percentage) }}
            />
            {latest.milestone}
          </span>
          {latest.remarks && (
            <div style={{ marginTop: 2, fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
              {latest.remarks}
            </div>
          )}
        </td>

        <td style={{ paddingLeft: 16, paddingRight: 16, minWidth: 170 }}>
          <div className="ongoing-card__progress">
            <div className="ongoing-card__bar">
              <div
                className="ongoing-card__bar-fill"
                style={{ width: `${percentage}%` }}
              />
            </div>
            <span className="ongoing-card__pct">{percentage}%</span>
          </div>
        </td>

        <td style={{ paddingLeft: 16, paddingRight: 16 }}>
          <span className={`badge ${cls}`}>{text}</span>
        </td>

        <td style={{ paddingLeft: 16, paddingRight: 16, textAlign: 'center' }}>{updates.length}</td>

        <td style={{ paddingLeft: 16, paddingRight: 16, whiteSpace: 'nowrap' }}>
          {formatDate(latest.created_at)}
        </td>

        <td className="table__actions" style={{ paddingLeft: 16, paddingRight: 24 }}>
          {history > 0 ? (
            <button
              type="button"
              className="btn btn--icon btn--ghost"
              onClick={() => setOpen(o => !o)}
              aria-expanded={open}
              title={open ? 'Hide milestone history' : `Show milestone history (${history})`}
              aria-label={open ? 'Hide milestone history' : `Show milestone history (${history})`}
            >
              <i className={`fas fa-chevron-${open ? 'up' : 'down'}`} />
            </button>
          ) : (
            <span style={{ color: 'var(--text-muted)' }}>—</span>
          )}
        </td>
      </tr>

      {open && history > 0 && (
        <tr>
          <td colSpan={8} style={{ padding: '0 24px 16px', background: 'var(--bg-card-hover)' }}>
            <ol className="ongoing-timeline">
              {updates.map((u, i) => <TimelineEntry key={u.id} u={u} isLatest={i === 0} />)}
            </ol>
          </td>
        </tr>
      )}
    </>
  );
}

/* ── main page ────────────────────────────────────────────────────────── */
export default function Progress() {
  const { user } = useAuth();
  const isFaculty = user?.role === 'faculty';
  const isManager = ['admin', 'coordinator', 'staff'].includes(user?.role);
  const canWrite = isFaculty;

  const [flash,    setFlash]    = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setF]  = useState({ proposal_id: '', milestone: '', percentage: '', remarks: '' });
  const [selectedProgress, setSelectedProgress] = useState(0);
  const [saving, setSaving]     = useState(false);
  // Completion bucket is derived per project on the page; everything else filters server-side.
  const [filter, setFilter]     = useState('all'); // all | complete | in-progress | early
  const filters = useFilters(FILTER_FIELDS);
  const { filterParams } = filters;
  const { data: options } = useFetch('/proposals/filter-options');

  const { data: progressData, loading, error, refetch } = useFetch(
    '/progress', { ...filterParams, per_page: 100 }, { allPages: true },
  );
  const serverTotal = progressData?.data?.length ?? 0;

  // ProposalComboBox fetches server-side with search so there is no row cap.

  const upd = (k) => (e) => setF(f => ({ ...f, [k]: e.target.value }));

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextPercentage = Number(form.percentage);
    if (!form.proposal_id || !form.milestone.trim()) {
      setFlash({ type: 'danger', msg: 'Select an ongoing proposal and enter a milestone.' });
      return;
    }
    if (form.percentage === '' || !Number.isInteger(nextPercentage) || nextPercentage < selectedProgress || nextPercentage > 100) {
      setFlash({ type: 'danger', msg: `Progress must be a whole number from ${selectedProgress}% to 100%.` });
      return;
    }
    setSaving(true);
    try {
      await progressApi.add({ ...form, percentage: nextPercentage });
      setFlash({ type: 'success', msg: 'Progress update saved.' });
      setShowForm(false);
      setF({ proposal_id: '', milestone: '', percentage: '', remarks: '' });
      setSelectedProgress(0);
      refetch();
    } catch (err) {
      setFlash({ type: 'danger', msg: err.response?.data?.error || 'Failed to save.' });
    } finally { setSaving(false); }
  };

  /* ── Group the flat update feed into one entry per proposal ─────────
     The newest update supplies the milestone and the proposal supplies current progress. */
  const projects = useMemo(() => {
    const byProposal = new Map();
    for (const u of progressData?.data ?? []) {
      const key = u.proposal_id;
      if (!byProposal.has(key)) {
        byProposal.set(key, {
          id: key,
          title: u.proposal_title,
          researcher: [u.first_name, u.last_name].filter(Boolean).join(' '),
          updates: [],
        });
      }
      byProposal.get(key).updates.push(u);
    }
    return [...byProposal.values()]
      .map(p => {
        // Don't rely on ordering surviving the paged fetch — sort each history.
        const sorted = [...p.updates].sort((a, b) => new Date(b.created_at) - new Date(a.created_at) || b.id - a.id);
        const latest = sorted[0];
        return { ...p, updates: sorted, latest, percentage: Number(latest.proposal_progress ?? latest.percentage) };
      })
      .sort((a, b) => new Date(b.latest.created_at) - new Date(a.latest.created_at));
  }, [progressData]);

  /* Derived stats — project-centric, since the page now lists projects */
  const stats = useMemo(() => {
    const complete = projects.filter(p => p.percentage === 100).length;
    const avgPct   = projects.length
      ? Math.round(projects.reduce((s, p) => s + p.percentage, 0) / projects.length)
      : 0;
    return { active: projects.length - complete, complete, avgPct, total: serverTotal };
  }, [projects, serverTotal]);

  /* Per-bucket counts so each filter chip shows what it would yield */
  const counts = useMemo(() => {
    const c = { all: projects.length, complete: 0, 'in-progress': 0, early: 0 };
    for (const p of projects) c[bucketOf(p.percentage)] += 1;
    return c;
  }, [projects]);

  /* Projects in the chosen completion bucket (search and the rest are applied server-side) */
  const filtered = useMemo(
    () => projects.filter(p => filter === 'all' || bucketOf(p.percentage) === filter),
    [projects, filter]
  );

  const fields = [
    { key: 'search', type: 'search', placeholder: 'Search project, reference code, researcher or milestone…' },
    { key: 'campus', type: 'multi', label: 'Campus', options: toOptions(options?.campus) },
    { key: 'college', type: 'multi', label: 'College / School', options: toOptions(options?.college) },
    { key: 'cycle_year', type: 'select', label: 'Year', allLabel: 'All Years', options: toOptions(options?.cycle_year) },
    { key: 'quarter', type: 'select', label: 'Quarter', allLabel: 'All Quarters', options: [1, 2, 3, 4].map(q => ({ value: String(q), label: `Q${q}` })) },
    { key: 'submission_type', type: 'select', label: 'Track', allLabel: 'All Tracks', options: [
      { value: 'proposal', label: 'Proposals' }, { value: 'complete_paper', label: 'Complete Papers' },
    ] },
    { key: 'department', type: 'multi', label: 'Department', options: toOptions(options?.department) },
  ];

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
          <h1 className="content__title">Ongoing Research</h1>
          <p className="content__subtitle">Milestone progress across active research projects.</p>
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
        {isManager && (
          <div className="content__actions">
            <Link
              to="/update-cycles"
              className="btn btn--outline"
              style={{ display: 'inline-flex', alignItems: 'center', gap: 6, borderColor: 'var(--color-primary)', color: 'var(--color-primary)' }}
              title="Launch or monitor faculty update cycles to request updates from all active research teams"
            >
              <i className="fas fa-bullhorn" />
              <span>Request / Manage Updates</span>
            </Link>
          </div>
        )}
      </div>

      {flash && <FlashMessage type={flash.type} message={flash.msg} onClose={() => setFlash(null)} />}

      {/* ── Summary stats ─────────────────────────────────────────────── */}
      {!loading && !error && projects.length > 0 && (
        <div className="summary-cards">
          <StatCard icon="fa-diagram-project" label="Active Projects"    value={stats.active}       color="var(--color-secondary)" />
          <StatCard icon="fa-check-double"    label="Completed"          value={stats.complete}     color="var(--color-success)"   />
          <StatCard icon="fa-chart-pie"       label="Average Completion" value={`${stats.avgPct}%`} color="var(--color-primary)"   />
          <StatCard icon="fa-layer-group"     label="Updates Logged"     value={stats.total}        color="var(--color-accent)"    />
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
                onChange={(id, proposal) => {
                  const current = Number(proposal?.progress_percent) || 0;
                  setSelectedProgress(current);
                  setF(f => ({ ...f, proposal_id: id, percentage: id ? current : '' }));
                }}
                required
                progressOnly
              />
              <div style={{ marginTop: 6, fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                Only research already marked as ongoing can receive progress updates.
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 'var(--space-4)' }}>
              <MilestoneSuggestionPicker
                value={form.milestone}
                onChange={milestone => setF(f => ({ ...f, milestone }))}
                placeholder="e.g. Data collection completed, Phase 1 field testing"
                required
              />
            </div>

            <div className="form-row">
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
                    min={selectedProgress} max={100} step={1} required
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
                {form.proposal_id && (
                  <div style={{ marginTop: 6, fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                    Current progress is {selectedProgress}%. New updates cannot move it backward.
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
              <button type="submit" className="btn btn--primary" disabled={
                saving || !form.proposal_id || !form.milestone.trim() ||
                form.percentage === '' || !Number.isInteger(Number(form.percentage)) ||
                Number(form.percentage) < selectedProgress || Number(form.percentage) > 100
              }>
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

      <FilterBar fields={fields} filters={filters} primaryCount={4} />

      {/* ── Loading / error ─────────────────────────────────────────────── */}
      {loading && <ProgressSkeleton />}
      {error   && <LoadError message={error} onRetry={refetch} />}

      {/* ── Content ─────────────────────────────────────────────────────── */}
      {!loading && !error && (
        projects.length === 0 && filters.activeCount > 0 ? (
          <div className="card">
            <div className="empty-state">
              <i className="fas fa-filter empty-state__icon" />
              <h3 className="empty-state__title">No projects match these filters</h3>
              <p className="empty-state__body">
                <button type="button" className="btn btn--ghost btn--sm" onClick={filters.clear}>Clear filters</button>
              </p>
            </div>
          </div>
        ) : projects.length === 0 ? (
          <div className="card">
            <div className="empty-state">
              <i className="fas fa-chart-line empty-state__icon" />
              <h3 className="empty-state__title">No ongoing research yet</h3>
              <p className="empty-state__body">
                {canWrite
                  ? 'Click "Log Update" above to record your first milestone.'
                  : 'No milestones have been logged for any proposal yet.'}
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Completion buckets */}
            <div className="ongoing-toolbar">
              <div className="filter-chips">
                {FILTERS.map(f => (
                  <button
                    key={f.key}
                    className={`filter-chip${filter === f.key ? ' filter-chip--active' : ''}`}
                    onClick={() => setFilter(f.key)}
                  >
                    <i className={`fas ${f.icon}`} />
                    {f.label}
                    <span className="filter-chip__count">{counts[f.key]}</span>
                  </button>
                ))}
              </div>

            </div>

            {filtered.length === 0 ? (
              <div className="card">
                <div className="empty-state" style={{ padding: 'var(--space-8) 0' }}>
                  <i className="fas fa-filter empty-state__icon" style={{ fontSize: '2rem' }} />
                  <h3 className="empty-state__title">No projects match</h3>
                  <p className="empty-state__body">No project in this selection is at that stage.</p>
                </div>
              </div>
            ) : (
              <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <div style={{ overflowX: 'auto' }}>
                  <table className="table" style={{ minWidth: 980 }}>
                    <thead>
                      <tr>
                        <th className="table__rownum" style={{ paddingLeft: 24, paddingRight: 16 }}>#</th>
                        <th style={{ paddingLeft: 16, paddingRight: 16 }}>Project</th>
                        <th style={{ paddingLeft: 16, paddingRight: 16 }}>Latest Milestone</th>
                        <th style={{ paddingLeft: 16, paddingRight: 16 }}>Progress</th>
                        <th style={{ paddingLeft: 16, paddingRight: 16 }}>Status</th>
                        <th style={{ paddingLeft: 16, paddingRight: 16, textAlign: 'center' }}>Updates</th>
                        <th style={{ paddingLeft: 16, paddingRight: 16 }}>Last Logged</th>
                        <th style={{ paddingLeft: 16, paddingRight: 24 }}>History</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((p, i) => (
                        <ProjectRow key={p.id} project={p} index={i + 1} />
                      ))}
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
