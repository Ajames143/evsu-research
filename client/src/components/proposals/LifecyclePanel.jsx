import { useFetch } from '../../hooks/useFetch.js';
import { formatDate } from '../../utils/helpers.js';
import LoadError from '../ui/LoadError.jsx';
import StageStepper, { stepperSteps } from './StageStepper.jsx';

/**
 * Displays proposal progress and, on complete papers, the project's tracks.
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

// Earlier lifecycle responses only include the hearing track's display status.
const STAGE_BY_HEARING_TEXT = {
  'Proposal draft — not submitted': 'draft',
  'Draft — not submitted': 'draft',
  'Draft - not Submitted': 'draft',
  Submitted: 'submitted',
  Ongoing: 'presented_draft',
  'For Research Hearing': 'research_hearing',
  'Proposal Hearing': 'research_hearing',
  'Hearing Completed — outcome pending': 'review_completed',
  Deferred: 'deferred',
  'For Revision': 'revision',
  Revision: 'revision',
  'Not Approved': 'rejected',
};

/**
 * The proposal's steps, shown as items in the same grid as the project tracks.
 * Ongoing is a draft already presented (presented_draft), before the hearing;
 * approved reads Accepted; once marked ongoing it reads Ongoing Study.
 */
const PROPOSAL_STEPS = ['Draft - not Submitted', 'Submitted', 'Ongoing', 'Proposal Hearing', 'Revision', 'Accepted', 'Ongoing Study'];
const PROPOSAL_STEP_OF = {
  draft: 0, submitted: 1, presented_draft: 2,
  research_hearing: 3, review_completed: 3, deferred: 3, rejected: 3,
  revision: 4,
  approved: 5, suspended: 5, terminated: 5,
  ongoing: 6, completed: 6,
};

function proposalStepItems(stage) {
  const current = PROPOSAL_STEP_OF[stage];
  if (current === undefined) return [];
  return PROPOSAL_STEPS.map((label, i) => {
    const key = `proposal_step_${i}`;
    if (i < current || (i === current && i === PROPOSAL_STEPS.length - 1 && stage !== 'ongoing')) {
      return { key, label, state: 'done', text: 'Completed' };
    }
    if (i > current) return { key, label, state: 'not_started', text: 'Not yet' };
    if (stage === 'rejected') return { key, label, state: 'attention', text: 'Not Approved' };
    if (stage === 'revision') return { key, label, state: 'attention', text: 'In progress' };
    return { key, label, state: 'in_progress', text: 'Current step' };
  });
}

/** The stage stepper's steps as lifecycle items, so the two always agree. */
const STEP_ITEM = {
  done:    { state: 'done',        text: 'Completed' },
  current: { state: 'in_progress', text: 'Current step' },
  todo:    { state: 'not_started', text: 'Not yet' },
};
function stepperItems(type, stage) {
  const steps = stepperSteps(type, stage);
  return steps && steps.map((step, i) => ({
    key: `stepper_step_${i}`, label: step.label,
    ...(step.state === 'current' && stage === 'revision' ? { state: 'attention', text: 'In progress' } : STEP_ITEM[step.state]),
  }));
}

// stepperType/stepperStage: what the record's stage stepper shows, passed by the
// record page so this list reflects the stepper step for step.
export default function LifecyclePanel({ proposalId, submissionType, stepperType, stepperStage }) {
  const { data, loading, error, refetch } = useFetch(`/proposals/${proposalId}/lifecycle`);
  if (error) return <LoadError compact message={error} onRetry={refetch} />;
  if (loading || !data) return null;

  const rated = data.opportunities.filter(o => o.rating);
  const isProposal = submissionType === 'proposal';
  const hearing = data.tracks.find(track => track.key === 'hearing');
  const proposal = data.project.proposal;
  const proposalStage = hearing?.state === 'done'
    ? 'approved'
    : proposal?.presented && proposal.stage === 'draft'
      ? 'presented_draft'
      : proposal?.stage ?? STAGE_BY_HEARING_TEXT[hearing?.text];
  // A record's lifecycle lists its stage stepper's steps, proposal or complete paper alike.
  const steps = stepperStage && stepperItems(stepperType || submissionType, stepperStage);
  const tracks = steps || (isProposal
    ? proposalStepItems(proposalStage)
    : data.tracks.filter(track => !proposalStage || track.key !== 'hearing'));

  return (
    <div className="card" style={{ padding: 'var(--space-6)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 'var(--space-3)', flexWrap: 'wrap', marginBottom: 'var(--space-4)' }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 'var(--text-base)', color: 'var(--text-primary)' }}>
            Research Lifecycle
          </div>
          {!isProposal && !steps && (
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
              {data.project.papers.length && data.project.proposal
                ? 'This proposal and its complete paper, on every track'
                : 'This research project, on every track'}
            </div>
          )}
        </div>
        <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', textAlign: 'right' }}>
          {data.last_update && <div>Last update: {formatDate(data.last_update)}</div>}
          <div>Last confirmed by researcher: {data.last_confirmed ? formatDate(data.last_confirmed) : 'Not yet'}</div>
        </div>
      </div>

      {proposalStage && !isProposal && !steps && (
        <section aria-label="Proposal progress" style={{ marginBottom: tracks.length ? 'var(--space-4)' : undefined, '--stage-label-white-space': 'normal' }}>
          <StageStepper submissionType="proposal" stage={proposalStage} />
        </section>
      )}

      {tracks.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: '2px var(--space-5)' }}>
          {tracks.map(track => {
            const status = STATE_STYLE[track.state] || STATE_STYLE.not_started;
            return (
              <div key={track.key} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '8px 0', borderBottom: '1px solid var(--border-color-subtle)' }}>
                <i className={`fas ${status.icon}`} style={{ color: status.color, marginTop: 3, width: 14, textAlign: 'center' }} aria-hidden="true" />
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', fontWeight: 600 }}>{track.label}</div>
                  <div style={{ fontSize: 'var(--text-sm)', color: track.state === 'not_started' || track.state === 'na' ? 'var(--text-muted)' : 'var(--text-primary)', fontWeight: 500 }}>
                    {track.text}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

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
