import { PROPOSAL_TRACKS, stageLabel } from '../../utils/constants.js';

/**
 * Horizontal stepper for a submission. A Proposal follows its five-step path
 * (Draft - not Submitted, Submitted, Ongoing, Proposal Hearing, Revision, Accepted); a
 * Complete Paper follows its stage track through "In-House Review".
 *
 * Stages that are not a step (Not Approved, suspended, terminated, and for a
 * complete paper revision and deferred) are shown as a callout instead.
 */
/**
 * A proposal's own path, the same steps as the Proposal Hearing item of the
 * Research Lifecycle (server/domain/lifecycle.js). Ongoing is a draft already
 * presented (pass stage 'presented_draft'); every hearing stage sits on
 * Proposal Hearing; approval reads Accepted, and once the researcher marks the
 * project ongoing it moves on to Ongoing Study (still running, so not ticked done).
 */
const PROPOSAL_PATH = [
  { key: 'draft',     label: 'Draft - not Submitted' },
  { key: 'submitted', label: 'Submitted' },
  { key: 'ongoing',   label: 'Ongoing' },
  { key: 'hearing',   label: 'Proposal Hearing' },
  { key: 'revision',  label: 'Revision', tone: 'warning' },
  { key: 'accepted',  label: 'Accepted' },
  { key: 'implementation', label: 'Ongoing Study' },
];
const PROPOSAL_STEP_OF = {
  draft: 0, submitted: 1, presented_draft: 2,
  research_hearing: 3, review_completed: 3, deferred: 3,
  revision: 4,
  approved: 5, ongoing: 6, completed: 6,
};
/** A final step that is still running: current, not done. */
const finalDone = stage => stage !== 'ongoing';

/** Step names that differ on the complete paper's stepper from its stage label elsewhere. */
const PAPER_STEP_LABELS = { draft: 'Saved', completed: 'Completed' };

/** Numbered steps joined by lines; the final step is ticked once reached. */
function Steps({ steps, currentIndex, finalIsDone = true }) {
  return (
    <div className="scroll-x" style={{ display: 'flex', alignItems: 'center', width: '100%', padding: 'var(--space-2) 0' }}>
      {steps.map((step, i) => {
        // Reaching the final stage completes the track, so it is checked too.
        const done   = currentIndex >= 0 && (i < currentIndex || (i === currentIndex && i === steps.length - 1 && finalIsDone));
        const active = i === currentIndex && !done;
        const accent = active && step.tone ? `var(--color-${step.tone})` : 'var(--color-primary)';
        const color  = done || active ? accent : 'var(--border-color)';
        return (
          <div key={step.key} style={{ display: 'flex', alignItems: 'center', minWidth: 'var(--stage-segment-width, auto)', flex: i < steps.length - 1 ? 1 : '0 0 auto' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, minWidth: 76, width: 'var(--stage-step-width, auto)', flexShrink: 0 }}
                 aria-current={i === currentIndex ? 'step' : undefined}>
              <div style={{
                width: 24, height: 24, borderRadius: '50%',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                // The current step is filled and checked like the finished ones; its bold label marks it.
                background: done || active ? accent : 'var(--border-color-subtle)',
                border: `2px solid ${color}`,
                color: done || active ? '#fff' : 'var(--text-muted)',
                fontSize: '0.7rem', fontWeight: 700, flexShrink: 0,
              }}>
                {done || i === currentIndex ? <i className="fas fa-check" aria-hidden="true" /> : i + 1}
              </div>
              <span style={{
                fontSize: 'var(--text-xs)', textAlign: 'center', maxWidth: '100%', whiteSpace: 'var(--stage-label-white-space, nowrap)',
                fontWeight: i === currentIndex ? 700 : 500,
                color: i === currentIndex ? 'var(--text-primary)' : 'var(--text-muted)',
              }}>
                {step.label}
              </span>
            </div>
            {i < steps.length - 1 && (
              <div style={{ flex: 1, height: 2, background: done ? 'var(--color-primary)' : 'var(--border-color)', margin: '0 4px', marginBottom: 18 }} />
            )}
          </div>
        );
      })}
    </div>
  );
}

/**
 * The stepper's steps as data — label and whether each is done, current or not
 * yet — so the Research Lifecycle lists exactly what the stepper shows.
 * Null for a stage the stepper shows as a callout instead (suspended, rejected…).
 */
export function stepperSteps(submissionType, stage) {
  const mark = (labels, current, lastDone = true) => labels.map((label, i) => ({
    label,
    state: i < current || (i === current && i === labels.length - 1 && lastDone) ? 'done'
      : i === current ? 'current' : 'todo',
  }));
  if (submissionType !== 'complete_paper') {
    return stage in PROPOSAL_STEP_OF ? mark(PROPOSAL_PATH.map(step => step.label), PROPOSAL_STEP_OF[stage], finalDone(stage)) : null;
  }
  const track = PROPOSAL_TRACKS.complete_paper;
  const onStep = stage === 'review_completed' ? track[2] : stage;
  const current = track.indexOf(onStep);
  if (current < 0) return null;
  return mark(track.map(step => (step === onStep && stage === 'review_completed'
    ? stageLabel(stage, submissionType) : (PAPER_STEP_LABELS[step] || stageLabel(step, submissionType)))), current);
}

export default function StageStepper({ submissionType, stage }) {
  const track = PROPOSAL_TRACKS[submissionType] || PROPOSAL_TRACKS.proposal;
  const isProposal = submissionType !== 'complete_paper';

  if (isProposal && stage in PROPOSAL_STEP_OF) {
    return <Steps steps={PROPOSAL_PATH} currentIndex={PROPOSAL_STEP_OF[stage]} finalIsDone={finalDone(stage)} />;
  }

  // Off-track stages are shown as a callout: revision and deferred in amber,
  // Not Approved in red.
  const OFF_TRACK = {
    revision: { icon: 'fa-rotate-left', tone: 'warning' },
    deferred: { icon: 'fa-clock',       tone: 'warning' },
    rejected: { icon: 'fa-xmark',       tone: 'danger' },
    suspended:  { icon: 'fa-circle-pause', tone: 'warning' },
    terminated: { icon: 'fa-circle-stop',  tone: 'danger' },
  };
  // A complete paper that was presented or published (the M&E Officer's view)
  // is finished, though its stored stage may still be draft.
  if (submissionType === 'complete_paper' && ['presented', 'published'].includes(stage)) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', gap: 'var(--space-2)',
        padding: 'var(--space-3) var(--space-4)', borderRadius: 'var(--radius-md)',
        background: 'var(--color-success-light)', color: 'var(--color-success)',
        fontSize: 'var(--text-sm)', fontWeight: 600,
      }}>
        <i className={`fas ${stage === 'published' ? 'fa-book-open' : 'fa-person-chalkboard'}`} aria-hidden="true" />
        {stageLabel(stage, submissionType)} · 100%
      </div>
    );
  }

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
        // Reaching the final stage completes the track, so it is checked too.
        const done   = currentIndex >= 0 && (i < currentIndex || (i === currentIndex && i === track.length - 1));
        const active = i === currentIndex;
        const color  = done || active ? 'var(--color-primary)' : 'var(--border-color)';
        return (
          <div key={step} style={{ display: 'flex', alignItems: 'center', minWidth: 'var(--stage-segment-width, auto)', flex: i < track.length - 1 ? 1 : '0 0 auto' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, minWidth: 76, width: 'var(--stage-step-width, auto)', flexShrink: 0 }}>
              <div style={{
                width: 24, height: 24, borderRadius: '50%',
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                // The current step is filled and checked like the finished ones (as on the
                // proposal track); its bold label marks it.
                background: done || active ? 'var(--color-primary)' : 'var(--border-color-subtle)',
                border: `2px solid ${color}`,
                color: done || active ? '#fff' : 'var(--text-muted)',
                fontSize: '0.7rem', fontWeight: 700, flexShrink: 0,
              }}>
                {done || active ? <i className="fas fa-check" aria-hidden="true" /> : i + 1}
              </div>
              <span style={{
                fontSize: 'var(--text-xs)', textAlign: 'center', maxWidth: '100%', whiteSpace: 'var(--stage-label-white-space, nowrap)',
                fontWeight: active ? 700 : 500,
                color: active ? 'var(--text-primary)' : 'var(--text-muted)',
              }}>
                {step === onStep && stage === 'review_completed' ? stageLabel(stage, submissionType) : (PAPER_STEP_LABELS[step] || stageLabel(step, submissionType))}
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
