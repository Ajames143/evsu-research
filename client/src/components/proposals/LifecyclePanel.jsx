import { useFetch } from '../../hooks/useFetch.js';
import { formatDate } from '../../utils/helpers.js';
import LoadError from '../ui/LoadError.jsx';

/**
 * Research Lifecycle Profile — where the whole project (the proposal and its
 * complete papers) stands on every track at once, rather than one status.
 * Built server-side in server/domain/lifecycle.js.
 */
const STATE_STYLE = {
  done:        { icon: 'fa-circle-check',       color: 'var(--color-success)' },
  in_progress: { icon: 'fa-circle-half-stroke', color: 'var(--color-info)' },
  attention:   { icon: 'fa-circle-exclamation', color: 'var(--color-danger)' },
  not_started: { icon: 'fa-circle',             color: 'var(--border-color)' },
  na:          { icon: 'fa-minus',              color: 'var(--text-muted)' },
};

const RATING_LABEL = { high: 'High', medium: 'Medium', low: 'Low' };

export default function LifecyclePanel({ proposalId }) {
  const { data, loading, error, refetch } = useFetch(`/proposals/${proposalId}/lifecycle`);
  if (error) return <LoadError compact message={error} onRetry={refetch} />;
  if (loading || !data) return null;

  const rated = data.opportunities.filter(o => o.rating);

  return (
    <div className="card" style={{ padding: 'var(--space-6)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-3)', flexWrap: 'wrap', marginBottom: 'var(--space-4)' }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 'var(--text-base)', color: 'var(--text-primary)' }}>
            <i className="fas fa-route" style={{ marginRight: 8, color: 'var(--color-primary)' }} />
            Research Lifecycle
          </div>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
            {data.project.papers.length && data.project.proposal
              ? 'This proposal and its complete paper, on every track'
              : 'This research project, on every track'}
          </div>
        </div>
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', textAlign: 'right' }}>
          {data.last_update && <div>Last update: {formatDate(data.last_update)}</div>}
          <div>Last confirmed by researcher: {data.last_confirmed ? formatDate(data.last_confirmed) : 'Not yet'}</div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '2px var(--space-5)' }}>
        {data.tracks.map(t => {
          const s = STATE_STYLE[t.state] || STATE_STYLE.not_started;
          return (
            <div key={t.key} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 0', borderBottom: '1px solid var(--border-color-subtle)' }}>
              <i className={`fas ${s.icon}`} style={{ color: s.color, marginTop: 3, width: 14, textAlign: 'center' }} aria-hidden="true" />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', fontWeight: 600 }}>{t.label}</div>
                <div style={{ fontSize: 'var(--text-sm)', color: t.state === 'not_started' || t.state === 'na' ? 'var(--text-muted)' : 'var(--text-primary)', fontWeight: 500 }}>
                  {t.text}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {rated.length > 0 && (
        <div style={{ marginTop: 'var(--space-4)', fontSize: 'var(--text-sm)', display: 'flex', flexWrap: 'wrap', gap: '4px 16px' }}>
          {rated.map(o => (
            <span key={o.dimension}>
              <span style={{ color: 'var(--text-muted)' }}>{o.label}:</span> <strong>{RATING_LABEL[o.rating]}</strong>
            </span>
          ))}
        </div>
      )}

      {data.follow_ups.length > 0 && (
        <div className="alert alert--warning" style={{ marginTop: 'var(--space-4)', marginBottom: 0 }}>
          <strong>Research is complete</strong> but has not progressed to: {data.follow_ups.join(', ')}.
        </div>
      )}
    </div>
  );
}
