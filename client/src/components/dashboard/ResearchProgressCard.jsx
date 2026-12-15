/**
 * Research Progress card — shown on the dashboard and on the Complete Papers
 * view of the research list.
 */
// Both rates are measured against the proposals presented at the Research
// Hearing (server/domain/researchProgress.js).
function ProgressRate({ label, count, base, rate, detail }) {
  return (
    <div>
      <div className="progress__label">
        <span className="progress__label-text">{label}</span>
        <span className="progress__label-value">{rate == null ? '—' : `${rate}%`}</span>
      </div>
      <div className="progress" role="progressbar" aria-label={label}
        aria-valuemin={0} aria-valuemax={100} aria-valuenow={rate ?? 0}>
        <div className="progress__bar" style={{ width: `${Math.min(rate ?? 0, 100)}%` }} />
      </div>
      <p className="text-muted" style={{ fontSize: 'var(--text-xs)', marginTop: 'var(--space-2)' }}>
        {count} of {base} {detail}
      </p>
    </div>
  );
}

export default function ResearchProgress({ progress, footnote }) {
  if (typeof progress?.presented_at_hearing !== 'number') return null;
  const base = progress.presented_at_hearing;
  return (
    <section className="card" style={{ padding: 'var(--space-6)', marginBottom: 'var(--space-5)' }}>
      <div className="cluster" style={{ justifyContent: 'space-between', marginBottom: 'var(--space-4)' }}>
        <h3 className="card__title">Research Progress</h3>
        <span className="text-muted" style={{ fontSize: 'var(--text-sm)' }}>
          <strong style={{ color: 'var(--text-primary)' }}>{base}</strong> proposal{base === 1 ? '' : 's'} presented at the Research Hearing
        </span>
      </div>
      {base === 0 ? (
        <p className="text-muted" style={{ fontSize: 'var(--text-sm)', margin: 0 }}>
          No proposals have been presented at the Research Hearing yet, so there is nothing to measure.
        </p>
      ) : (
        <div className="split">
          <ProgressRate label="% Completed" rate={progress.completed_percent}
            count={progress.completed} base={base} detail="have a completed paper" />
          <ProgressRate label="% Presented in Conference" rate={progress.conference_percent}
            count={progress.presented_at_conference} base={base} detail="were presented at a conference" />
        </div>
      )}
      {footnote && (
        <p className="text-muted" style={{ fontSize: 'var(--text-xs)', margin: 'var(--space-4) 0 0' }}>{footnote}</p>
      )}
    </section>
  );
}
