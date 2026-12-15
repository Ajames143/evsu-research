/**
 * Research Lifecycle Profile: where one research project stands on each
 * separate track, instead of a single status. A project is a proposal and the
 * complete paper(s) that complete it (migration 081 links); outputs linked to
 * either record count for the project.
 *
 * Each track reads one of
 *   done         reached, and verified where the output needs evidence
 *   in_progress  started, under review, or reported and awaiting verification
 *   attention    sent back, not approved, or past its end date
 *   not_started  nothing recorded yet
 *   na           does not apply (e.g. no proposal on file for a complete paper)
 */
const TECH_TRANSFER_LABELS = {
  potential: 'Potential', for_assessment: 'For Assessment', ready_for_transfer: 'Ready for Transfer',
  partner_identified: 'Partner Identified', transferred: 'Transferred', utilized: 'Utilized',
};
const IP_LABELS = {
  potential: 'Potential IP Identified', referred: 'Referred to Innovation Office', assessment: 'IP Assessment',
  application_prepared: 'Application Prepared', filed: 'Filed', granted: 'Registered/Granted',
};
const COMMERCIALIZATION_LABELS = {
  potential: 'Potential', under_assessment: 'Under Assessment', market_validation: 'Business/Market Validation',
  licensed: 'Licensed', commercialized: 'Commercialized', discontinued: 'Discontinued',
};
const POLICY_LABELS = { draft: 'Draft Policy', active: 'Adopted', superseded: 'Adopted (since superseded)', archived: 'Archived' };
const { POLICY_UTILIZATION_STAGES } = require('./policyUtilization');
const { IMPLEMENTATION_LABELS, implementationStatus } = require('./implementationStatus');
const { VERIFICATION_STATUS } = require('./verification');

const PUBLICATION_LABELS = {
  not_submitted: 'Not Submitted', submitted: 'Submitted', under_review: 'Under Review',
  revision: 'Revision', accepted: 'Accepted', published: 'Published',
};
const CONFERENCE_LABELS = {
  not_submitted: 'Not Submitted', submitted: 'Submitted', accepted: 'Accepted',
  presented: 'Presented', published_in_proceedings: 'Published in Proceedings',
};

const track = (key, label, state, text, extra = {}) => ({ key, label, state, text, ...extra });

/**
 * An output with its own pipeline: done once one record has reached the end
 * (and is verified); otherwise the furthest record's step.
 */
function pipeline(key, label, records, { statusOf, order, doneAt, labels, noneText, doneText }) {
  const reached = records.filter(r => doneAt.includes(statusOf(r)));
  if (reached.length) {
    return evidenced(key, label, reached, { doneText, reportedText: 'Reported — awaiting verification', noneText });
  }
  if (!records.length) return track(key, label, 'not_started', noneText, { count: 0 });
  const furthest = [...records].sort((a, b) => order.indexOf(statusOf(b)) - order.indexOf(statusOf(a)))[0];
  const status = statusOf(furthest);
  return outputStage(key, label, furthest, labels[status] || status, {
    state: status === 'revision' ? 'attention' : status === 'not_submitted' ? 'not_started' : 'in_progress',
    extra: { count: records.length },
  });
}

const isVerified = (r) => r.verification_status === VERIFICATION_STATUS.VERIFIED;
const isReturned = (r) => r.verification_status === VERIFICATION_STATUS.RETURNED;

function outputStage(key, label, record, text, { reached = false, state = 'in_progress', extra = {} } = {}) {
  if (isReturned(record)) return track(key, label, 'attention', 'Returned for correction', extra);
  if (!reached) return track(key, label, state, text, extra);
  return isVerified(record)
    ? track(key, label, 'done', text, extra)
    : track(key, label, 'in_progress', `${text} — awaiting verification`, extra);
}

/** Outputs that need evidence: done once one is verified, in progress while reported. */
function evidenced(key, label, records, { doneText, reportedText, noneText }) {
  if (!records.length) return track(key, label, 'not_started', noneText, { count: 0 });
  const verified = records.filter(isVerified);
  if (verified.length) return track(key, label, 'done', doneText(verified), { count: records.length, verified: verified.length });
  const returned = records.some(isReturned);
  return track(key, label, returned ? 'attention' : 'in_progress',
    returned ? 'Returned for correction' : reportedText, { count: records.length, verified: 0 });
}

/**
 * The proposal's own path, in five steps:
 *   Draft - not Submitted → Submitted → Proposal Hearing → Revision → Accepted
 * Every hearing stage (scheduled, held with the outcome pending, deferred)
 * reads as Proposal Hearing. A rejected proposal is off that path and says so.
 * The key stays 'hearing' for the readers that look it up.
 */
const PROPOSAL_STEPS = {
  draft:            ['not_started', 'Draft - not Submitted'],
  submitted:        ['in_progress', 'Submitted'],
  research_hearing: ['in_progress', 'Proposal Hearing'],
  review_completed: ['in_progress', 'Proposal Hearing'],
  deferred:         ['in_progress', 'Proposal Hearing'],
  revision:         ['attention',   'Revision'],
  approved:         ['done',        'Accepted'],
  ongoing:          ['done',        'Accepted'],
  completed:        ['done',        'Accepted'],
  suspended:        ['done',        'Accepted'],
  terminated:       ['done',        'Accepted'],
  rejected:         ['attention',   'Not Approved'],
};

function hearingTrack(proposal) {
  const label = 'Proposal Hearing';
  if (!proposal) return track('hearing', label, 'na', 'No proposal on file');
  // A draft already presented is Ongoing, between Submitted and the hearing,
  // as the research lists show it (domain/proposalFilters.js).
  const presentedDraft = proposal.stage === 'draft' && Number(proposal.is_presented_draft) === 1;
  const [state, text] = presentedDraft
    ? ['in_progress', 'Ongoing']
    : PROPOSAL_STEPS[proposal.stage] || ['not_started', 'No proposal status recorded'];
  return track('hearing', label, state, text);
}

function implementationTrack(proposal, papers, today) {
  const label = 'Implementation';
  const filedPapers = papers.filter(paper => paper.stage !== 'draft');
  const hasCompletedPaper = filedPapers.some(paper => paper.stage === 'completed' || Number(paper.is_ongoing_study) !== 1);
  if (!proposal) {
    if (hasCompletedPaper) return track('implementation', label, 'done', 'Completed (complete paper filed)');
    if (papers.some(paper => Number(paper.is_ongoing_study) === 1)) {
      return track('implementation', label, 'in_progress', 'Ongoing (reported in the research record)');
    }
    if (papers.length) return track('implementation', label, 'not_started', 'No implementation status recorded');
    return track('implementation', label, 'na', 'No proposal on file');
  }
  if (hasCompletedPaper && !['completed', 'suspended', 'terminated'].includes(proposal.stage)) {
    return track('implementation', label, 'done', 'Completed (complete paper filed)');
  }
  const progress = proposal.progress_percent === null || proposal.progress_percent === undefined ? null : Number(proposal.progress_percent);
  const status = implementationStatus(proposal, today);
  if (!status) return track('implementation', label, 'not_started', 'Not started');
  const STATE = {
    not_started: 'not_started', on_schedule: 'in_progress', due_soon: 'in_progress',
    delayed: 'attention', past_due: 'attention', completed: 'done', suspended: 'attention', terminated: 'attention',
  };
  const withProgress = ['on_schedule', 'delayed', 'due_soon', 'past_due'].includes(status) && progress !== null
    ? ` — ${progress}%` : '';
  return track('implementation', label, STATE[status], `${IMPLEMENTATION_LABELS[status]}${withProgress}`,
    { end_date: proposal.end_date, progress, implementation_status: status });
}

function inHouseReviewTrack(papers, implementationDone) {
  const label = 'In-House Review';
  if (!papers.length) {
    return track('in_house_review', label, 'not_started', implementationDone ? 'No complete paper filed yet' : 'Not started');
  }
  // The furthest-along paper speaks for the project.
  const order = ['draft', 'rejected', 'revision', 'submitted', 'in_house_review', 'review_completed', 'approved', 'ongoing', 'completed'];
  const paper = [...papers].sort((a, b) => order.indexOf(b.stage) - order.indexOf(a.stage))[0];
  const extra = { record_id: paper.id };
  switch (paper.stage) {
    case 'draft':           return track('in_house_review', label, 'not_started', 'Complete Paper draft — not submitted', extra);
    case 'submitted':       return track('in_house_review', label, 'in_progress', 'Submitted', extra);
    case 'in_house_review': return track('in_house_review', label, 'in_progress', 'For In-House Review', extra);
    case 'review_completed': return track('in_house_review', label, 'in_progress', 'Review Completed — outcome pending', extra);
    case 'revision':        return track('in_house_review', label, 'attention', 'For Revision', extra);
    case 'rejected':        return track('in_house_review', label, 'attention', 'Not Accepted', extra);
    case 'approved':
    case 'ongoing':
    case 'completed':       return track('in_house_review', label, 'done', 'Completed', extra);
    default:                return track('in_house_review', label, 'not_started', 'No review status recorded', extra);
  }
}

function ipTrack(transfers) {
  const label = 'Intellectual Property';
  const order = ['potential', 'referred', 'assessment', 'application_prepared', 'filed', 'granted'];
  const ip = transfers.filter(t => order.includes(t.ip_status))
    .sort((a, b) => order.indexOf(b.ip_status) - order.indexOf(a.ip_status));
  if (!ip.length) return track('ip', label, 'not_started', 'Not yet initiated');
  const furthest = ip[0];
  const text = IP_LABELS[furthest.ip_status];
  return outputStage('ip', label, furthest, text, { reached: furthest.ip_status === 'granted' });
}

function techTransferTrack(transfers) {
  const label = 'Technology Transfer';
  if (!transfers.length) return track('tech_transfer', label, 'not_started', 'Not started');
  const latest = transfers[0];
  const text = TECH_TRANSFER_LABELS[latest.stage] || latest.stage;
  if (latest.status === 'terminated') return track('tech_transfer', label, 'attention', `${text} — terminated`);
  const transferred = ['transferred', 'utilized'].includes(latest.stage);
  return outputStage('tech_transfer', label, latest, text, { reached: transferred });
}

function commercializationTrack(records) {
  const label = 'Commercialization';
  if (!records.length) return track('commercialization', label, 'not_started', 'Not started');
  const latest = records[0];
  const text = COMMERCIALIZATION_LABELS[latest.stage] || latest.stage;
  if (latest.stage === 'discontinued') return track('commercialization', label, 'attention', text);
  const launched = ['licensed', 'commercialized'].includes(latest.stage);
  return outputStage('commercialization', label, latest, text, { reached: launched });
}

function policyTrack(policies, utilizations = []) {
  const label = 'Policy Utilization';
  if (utilizations.length) {
    return pipeline('policy', label, utilizations, {
      statusOf: (r) => r.stage,
      order: Object.keys(POLICY_UTILIZATION_STAGES),
      doneAt: ['adopted', 'implemented'],
      labels: POLICY_UTILIZATION_STAGES,
      doneText: (v) => (v.some(r => r.stage === 'implemented') ? 'Implemented' : 'Adopted'),
      noneText: 'None recorded',
    });
  }
  if (!policies.length) return track('policy', label, 'not_started', 'None recorded');
  const adopted = policies.find(p => ['active', 'superseded'].includes(p.status));
  const p = adopted || policies[0];
  return track('policy', label, adopted ? 'done' : 'in_progress', `${POLICY_LABELS[p.status] || p.status}: ${p.title}`);
}

/**
 * @param {object} records { proposal, papers, conferences, publications, transfers, commercialization, policies, publishedFlag }
 *   transfers / commercialization newest first.
 */
function buildLifecycle(records, today = new Date().toISOString().slice(0, 10)) {
  const { proposal = null, papers = [], conferences = [], publications = [], transfers = [], commercialization = [], policies = [], policyUtilizations = [] } = records;

  const implementation = implementationTrack(proposal, papers, today);
  const publicationTrack = !publications.length && records.publishedFlag
    ? track('publication', 'Publication', 'done', 'Published (flagged on the submission)', { count: 0 })
    : pipeline('publication', 'Publication', publications, {
      statusOf: (r) => r.publication_status || 'published',
      order: Object.keys(PUBLICATION_LABELS),
      doneAt: ['published'],
      labels: PUBLICATION_LABELS,
      doneText: (v) => `Published${v.length > 1 ? ` (${v.length})` : ''}`,
      noneText: 'No publication recorded',
    });

  // A complete paper with no proposal never went through the proposal steps:
  // In-House Review is where it starts. Implementation stays only while it
  // carries news of its own (an ongoing study reported in the record).
  const proposalTracks = proposal
    ? [hearingTrack(proposal), implementation]
    : (implementation.state === 'in_progress' ? [implementation] : []);

  const tracks = [
    ...proposalTracks,
    inHouseReviewTrack(papers, implementation.state === 'done'),
    pipeline('conference', 'Conference Presentation', conferences, {
      statusOf: (r) => r.conference_status || 'presented',
      order: Object.keys(CONFERENCE_LABELS),
      doneAt: ['presented', 'published_in_proceedings'],
      labels: CONFERENCE_LABELS,
      doneText: (v) => (v.some(r => r.conference_status === 'published_in_proceedings')
        ? 'Published in Proceedings'
        : `Presented${v.length > 1 ? ` (${v.length})` : ''}`),
      noneText: 'Not yet presented',
    }),
    publicationTrack,
    ipTrack(transfers),
    techTransferTrack(transfers),
    commercializationTrack(commercialization),
    policyTrack(policies, policyUtilizations),
  ];

  // What ORME could follow up: finished work that has gone no further.
  const researchDone = tracks.find(t => t.key === 'in_house_review').state === 'done' || implementation.state === 'done';
  const followUps = researchDone
    ? tracks.filter(t => ['conference', 'publication', 'ip', 'tech_transfer', 'policy'].includes(t.key) && t.state === 'not_started')
      .map(t => t.label)
    : [];

  return { tracks, follow_ups: followUps };
}

module.exports = { buildLifecycle };
