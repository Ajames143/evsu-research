import { PROPOSAL_TRACKS, STAGE_LABELS } from '../../utils/constants.js';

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

  // Both 'revision' and legacy 'rejected' rows are shown as an amber callout.
  // 'rejected' can no longer be reached going forward; it only exists in old data.
  if (stage === 'revision' || stage === 'rejected') {
    const isRevision = stage === 'revision';
    const label = isRevision ? STAGE_LABELS.revision : 'Revision Needed (Legacy)';
    return (
      <div style={{
        display: 'flex', alignItems: 'center', gap: 'var(--space-2)',
        padding: 'var(--space-3) var(--space-4)', borderRadius: 'var(--radius-md)',
        background: 'var(--color-warning-light)',
        color: 'var(--color-warning)',
        fontSize: 'var(--text-sm)', fontWeight: 600,
      }}>
        <i className="fas fa-rotate-left" />
        {label}
      </div>
    );
  }

  const currentIndex = track.indexOf(stage);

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
                {STAGE_LABELS[step]}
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
