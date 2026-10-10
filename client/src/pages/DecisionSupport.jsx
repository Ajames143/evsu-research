import { useEffect } from 'react';
import { useFetch } from '../hooks/useFetch.js';
import { useAuth } from '../contexts/AuthContext.jsx';
import { SkeletonTable } from '../components/ui/Skeleton.jsx';
import LoadError from '../components/ui/LoadError.jsx';

/**
 * Decision Support — what the research data says management should act on.
 * Findings are computed per college against benchmarks in
 * server/domain/decisionSupport.js; a coordinator or executive limited to a
 * campus or college sees only theirs.
 */
const fmtPct = (v) => (v === null || v === undefined ? '—' : `${v}%`);

const KPIS = [
  { key: 'publication_conversion', label: 'Completed → published', format: fmtPct, caption: d => `${d.completed_studies} completed studies` },
  { key: 'overdue_share',          label: 'Active projects overdue', format: fmtPct, caption: d => `${d.active_projects} active projects` },
  { key: 'participation',          label: 'Faculty participation', format: fmtPct, caption: () => 'Filed research in the last two years' },
  { key: 'tech_transfer_referral', label: 'Tech-transfer referral', format: fmtPct, caption: () => 'Rated candidates with a transfer case' },
  { key: 'unfunded_potential',     label: 'Unfunded potential', format: v => v ?? 0, caption: () => 'Rated for external funding, not yet funded' },
];

export default function DecisionSupport() {
  const { user } = useAuth();
  const { data, loading, error, refetch } = useFetch('/reports/decision-support');
  useEffect(() => { document.title = 'Decision Support | EVSU RMEIMS'; }, []);

  const area = [user?.scope_campus, user?.scope_college].filter(Boolean).join(' · ');

  return (
    <div className="content animate-in">
      <div className="content__header">
        <div>
          <h1 className="content__title">Decision Support</h1>
          <p className="content__subtitle">
            Gaps and opportunities in {area || 'the university'}'s research, with the response each one suggests.
          </p>
        </div>
      </div>

      {loading && <SkeletonTable />}
      {error && <LoadError message={error} onRetry={refetch} />}

      {data && (
        <>
          <div className="card metrics-strip" style={{ marginBottom: 'var(--space-5)' }}>
            {KPIS.map(k => (
              <div key={k.key} className="metric">
                <span className="metric__label">{k.label}</span>
                <span className="metric__value">{k.format(data.kpis[k.key])}</span>
                <span className="metric__caption">{k.caption(data.kpis)}</span>
              </div>
            ))}
          </div>

          <h2 className="card__title" style={{ marginBottom: 'var(--space-3)' }}>Findings</h2>
          {data.insights.length === 0 ? (
            <div className="card" style={{ marginBottom: 'var(--space-5)' }}>
              <div className="empty-state">
                <i className="fas fa-circle-check empty-state__icon empty-state__icon--success" />
                <p className="empty-state__body">No figure is below its benchmark.</p>
              </div>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 'var(--space-3)', marginBottom: 'var(--space-6)' }}>
              {data.insights.map(i => (
                <div key={i.key} className="card" style={{ padding: 'var(--space-4) var(--space-5)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
                    <span className={`badge badge--sm ${i.severity === 'high' ? 'badge--danger' : 'badge--warning'}`}>
                      {i.severity === 'high' ? 'High priority' : 'Watch'}
                    </span>
                    <strong>{i.title}</strong>
                    <span style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>· {i.area}</span>
                  </div>
                  <p style={{ margin: 'var(--space-2) 0', fontSize: 'var(--text-sm)' }}>{i.finding}</p>
                  <p style={{ margin: 0, fontSize: 'var(--text-sm)', color: 'var(--color-primary)', fontWeight: 600 }}>
                    <i className="fas fa-arrow-right" style={{ marginRight: 6 }} />{i.action}
                  </p>
                </div>
              ))}
            </div>
          )}

          <h2 className="card__title" style={{ marginBottom: 'var(--space-3)' }}>By college</h2>
          <div className="card" style={{ padding: 0, overflow: 'hidden', marginBottom: 'var(--space-6)' }}>
            <div className="table-scroll">
              <table className="table" style={{ minWidth: 820 }}>
                <thead>
                  <tr>
                    <th style={{ paddingLeft: 24 }}>College</th>
                    <th style={{ textAlign: 'right' }}>Published / completed</th>
                    <th style={{ textAlign: 'right' }}>Overdue / active</th>
                    <th style={{ textAlign: 'right' }}>Participating faculty</th>
                    <th style={{ textAlign: 'right', paddingRight: 24 }}>Tech transfer referred</th>
                  </tr>
                </thead>
                <tbody>
                  {data.by_college.map(c => (
                    <tr key={c.college}>
                      <td style={{ paddingLeft: 24, fontWeight: 600 }}>{c.college}</td>
                      <td style={{ textAlign: 'right' }}>{c.completed ? `${c.published} / ${c.completed} (${fmtPct(c.publication_conversion)})` : '—'}</td>
                      <td style={{ textAlign: 'right' }}>{c.active ? `${c.overdue} / ${c.active} (${fmtPct(c.overdue_share)})` : '—'}</td>
                      <td style={{ textAlign: 'right' }}>{c.faculty ? `${c.active_faculty} / ${c.faculty} (${fmtPct(c.participation)})` : '—'}</td>
                      <td style={{ textAlign: 'right', paddingRight: 24 }}>{c.tt_candidates ? `${c.tt_referred} / ${c.tt_candidates}` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="split split--even" style={{ gap: 'var(--space-5)' }}>
            <div className="card" style={{ padding: 'var(--space-5)' }}>
              <h2 className="card__title">Research agenda coverage</h2>
              <p className="form-hint" style={{ marginBottom: 'var(--space-3)' }}>Proposals filed under each priority agenda area, fewest first.</p>
              {data.agenda.map(a => (
                <div key={a.label} style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-3)', fontSize: 'var(--text-sm)', padding: '4px 0' }}>
                  <span>{a.label}</span>
                  <strong style={{ color: a.proposals <= data.benchmarks.agendaLowActivity.atMost ? 'var(--color-danger)' : 'var(--text-primary)' }}>{a.proposals}</strong>
                </div>
              ))}
            </div>

            <div className="card" style={{ padding: 'var(--space-5)' }}>
              <h2 className="card__title">URDEA agenda coverage</h2>
              <p className="form-hint" style={{ marginBottom: 'var(--space-3)' }}>Research filed under each University R&D and Extension Agenda, fewest first.</p>
              {(data.urdea || []).map(a => (
                <div key={a.label} style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-3)', fontSize: 'var(--text-sm)', padding: '4px 0' }}>
                  <span>{a.label}</span>
                  <strong style={{ color: a.proposals <= data.benchmarks.agendaLowActivity.atMost ? 'var(--color-danger)' : 'var(--text-primary)' }}>{a.proposals}</strong>
                </div>
              ))}
            </div>

            <div className="card" style={{ padding: 'var(--space-5)' }}>
              <h2 className="card__title">Research opportunities</h2>
              <p className="form-hint" style={{ marginBottom: 'var(--space-3)' }}>
                Official ORME ratings.{data.opportunities.pending_suggestions > 0 && ` ${data.opportunities.pending_suggestions} researcher suggestion(s) awaiting ORME.`}
              </p>
              <div className="table-wrapper">
              <table className="table">
                <thead><tr><th>Pathway</th><th style={{ textAlign: 'right' }}>High</th><th style={{ textAlign: 'right' }}>Medium</th><th style={{ textAlign: 'right' }}>Low</th></tr></thead>
                <tbody>
                  {data.opportunities.dimensions.map(d => (
                    <tr key={d.dimension}>
                      <td style={{ fontSize: 'var(--text-sm)' }}>{d.label}</td>
                      <td style={{ textAlign: 'right' }}>{d.high}</td>
                      <td style={{ textAlign: 'right' }}>{d.medium}</td>
                      <td style={{ textAlign: 'right' }}>{d.low}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
