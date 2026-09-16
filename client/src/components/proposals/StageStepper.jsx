import { PROPOSAL_TRACKS, stageLabel } from '../../utils/constants.js';

/**
 * Horizontal stepper over the stage track for a submission's type — a
 * Proposal shows "Research Hearing", a Complete Paper shows "In-House Review".
 *
 * Off-track stages (revision, and legacy rejected rows which now display as
 * "Revision Needed") are rendered as an amber callout instead of a step
 * because they don't map onto a fixed position in the sequence.
 */
export default function StageStepper({ submissionType, stage }) {
  const track = PROPOSAL_TRACKS[submissionType] || PROPOSAL_TRACKS.proposal;

  // Off-track stages are shown as a callout: revision and deferred in amber,
  // Not Approved in red.
  const OFF_TRACK = {
    revision: { icon: 'fa-rotate-left', tone: 'warning' },
    deferred: { icon: 'fa-clock',       tone: 'warning' },
    rejected: { icon: 'fa-xmark',       tone: 'danger' },
    suspended:  { icon: 'fa-circle-pause', tone: 'warning' },
    terminated: { icon: 'fa-circle-stop',  tone: 'danger' },
  };
  if (OFF_TRACK[stage]) {
    const { icon, tone } = OFF_TRACK[stage];
    return (
      <div style={{
        display: 'flex', alignItems: 'center', gap: 'var(--space-2)',
        padding: 'var(--space-3) var(--space-4)', borderRadius: 'var(--radius-md)',
        background: `var(--color-${tone}-light)`,
        color: `var(--color-${tone})`,
        fontSize: 'var(--text-sm)', fontWeight: 600,
      }}>
        <i className={`fas ${icon}`} />
        {stageLabel(stage, submissionType)}
      </div>
    );
  }

  // A hearing marked completed sits on the hearing step, awaiting its outcome.
  const onStep = stage === 'review_completed' ? track[2] : stage;
  const currentIndex = track.indexOf(onStep);

  return (
    <div className="scroll-x" style={{ display: 'flex', alignItems: 'center', width: '100%', padding: 'var(--space-2) 0' }}>
      {track.map((step, i) => {
        const done   = currentIndex >= 0 && i < currentIndex;
        const active = i === currentIndex;
        const color  = done || active ? 'var(--color-primary)' : 'var(--border-color)';
        return (
          <div key={step} style={{ display: 'flex', alignItems: 'center', flex: i < track.length - 1 ? 1 : '0 0 auto' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, minWidth: 76, flexShrink: 0 }}>
              <div style={{
                width: 24, height: 24, borderRadius: '50%',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: done ? 'var(--color-primary)' : active ? 'var(--color-primary-light)' : 'var(--border-color-subtle)',
                border: `2px solid ${color}`,
                color: done ? '#fff' : active ? 'var(--color-primary)' : 'var(--text-muted)',
                fontSize: '0.7rem', fontWeight: 700, flexShrink: 0,
              }}>
                {done ? <i className="fas fa-check" /> : i + 1}
              </div>
              <span style={{
                fontSize: 'var(--text-xs)', textAlign: 'center', whiteSpace: 'nowrap',
                fontWeight: active ? 700 : 500,
                color: active ? 'var(--text-primary)' : 'var(--text-muted)',
              }}>
                {step === onStep && stage === 'review_completed' ? stageLabel(stage, submissionType) : stageLabel(step, submissionType)}
              </span>
            </div>
            {i < track.length - 1 && (
              <div style={{ flex: 1, height: 2, background: done ? 'var(--color-primary)' : 'var(--border-color)', margin: '0 4px', marginBottom: 18 }} />
            )}
          </div>
        );
      })}
    </div>
  );
}
