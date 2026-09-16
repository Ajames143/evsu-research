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
  disclosure: 'For Assessment (disclosure)', ip_filed: 'IP Filed', ip_granted: 'IP Granted',
  licensed: 'Licensed', deployed: 'Deployed', adopted: 'Adopted',
};
const COMMERCIALIZATION_LABELS = {
  prototype: 'Prototype', pilot: 'Pilot', market_ready: 'Market Ready',
  launched: 'Launched', scaled: 'Scaled', discontinued: 'Discontinued',
};
const POLICY_LABELS = { draft: 'Draft Policy', active: 'Adopted', superseded: 'Adopted (since superseded)', archived: 'Archived' };

const track = (key, label, state, text, extra = {}) => ({ key, label, state, text, ...extra });

const isVerified = (r) => r.verification_status === 'verified';

/** Outputs that need evidence: done once one is verified, in progress while reported. */
function evidenced(key, label, records, { doneText, reportedText, noneText }) {
  if (!records.length) return track(key, label, 'not_started', noneText, { count: 0 });
  const verified = records.filter(isVerified);
  if (verified.length) return track(key, label, 'done', doneText(verified), { count: records.length, verified: verified.length });
  const returned = records.some(r => r.verification_status === 'returned');
  return track(key, label, returned ? 'attention' : 'in_progress',
    returned ? 'Returned for correction' : reportedText, { count: records.length, verified: 0 });
}

function hearingTrack(proposal) {
  const label = 'Research Hearing';
  if (!proposal) return track('hearing', label, 'na', 'No proposal on file');
  switch (proposal.stage) {
    case 'draft':            return track('hearing', label, 'not_started', 'Draft, not submitted');
    case 'submitted':        return track('hearing', label, 'in_progress', 'Submitted');
    case 'research_hearing': return track('hearing', label, 'in_progress', 'For Research Hearing');
    case 'review_completed': return track('hearing', label, 'in_progress', 'Hearing Completed — outcome pending');
    case 'deferred':         return track('hearing', label, 'attention', 'Deferred');
    case 'revision':         return track('hearing', label, 'attention', 'For Revision');
    case 'rejected':         return track('hearing', label, 'attention', 'Not Approved');
    default:                 return track('hearing', label, 'done', 'Completed — Approved');
  }
}

function implementationTrack(proposal, papers, today) {
  const label = 'Implementation';
  if (!proposal) {
    return papers.length
      ? track('implementation', label, 'done', 'Completed (complete paper filed)')
      : track('implementation', label, 'na', 'No proposal on file');
  }
  // A complete paper handed in means the work was done, whatever stage the
  // proposal record was left at.
  if (proposal.stage !== 'completed' && papers.some(p => p.stage !== 'draft')) {
    return track('implementation', label, 'done', 'Completed (complete paper filed)');
  }
  const progress = proposal.progress_percent === null || proposal.progress_percent === undefined ? null : Number(proposal.progress_percent);
  const overdue = proposal.end_date && String(proposal.end_date).slice(0, 10) < today;
  switch (proposal.stage) {
    case 'approved':
      return track('implementation', label, overdue ? 'attention' : 'not_started',
        overdue ? 'For Implementation — end date passed' : 'For Implementation', { end_date: proposal.end_date });
    case 'ongoing':
      return track('implementation', label, overdue ? 'attention' : 'in_progress',
        `${overdue ? 'Overdue' : 'Ongoing'}${progress !== null ? ` — ${progress}%` : ''}`, { end_date: proposal.end_date, progress });
    case 'completed':
      return track('implementation', label, 'done', 'Completed', { end_date: proposal.end_date });
    default:
      return track('implementation', label, 'not_started', 'Not started');
  }
}

function inHouseReviewTrack(papers, implementationDone) {
  const label = 'In-House Review';
  if (!papers.length) {
    return track('in_house_review', label, 'not_started', implementationDone ? 'No complete paper filed yet' : 'Not started');
  }
  // The furthest-along paper speaks for the project.
  const order = ['draft', 'submitted', 'revision', 'in_house_review', 'review_completed', 'rejected', 'approved', 'ongoing', 'completed'];
  const paper = [...papers].sort((a, b) => order.indexOf(b.stage) - order.indexOf(a.stage))[0];
  const extra = { record_id: paper.id };
  switch (paper.stage) {
    case 'draft':           return track('in_house_review', label, 'not_started', 'Complete paper in draft', extra);
    case 'submitted':       return track('in_house_review', label, 'in_progress', 'Submitted', extra);
    case 'in_house_review': return track('in_house_review', label, 'in_progress', 'For In-House Review', extra);
    case 'review_completed': return track('in_house_review', label, 'in_progress', 'Review Completed — outcome pending', extra);
    case 'revision':        return track('in_house_review', label, 'attention', 'For Revision', extra);
    case 'rejected':        return track('in_house_review', label, 'attention', 'Not Accepted', extra);
    default:                return track('in_house_review', label, 'done', 'Accepted as Completed Research', extra);
  }
}

function ipTrack(transfers) {
  const label = 'Intellectual Property';
  const ip = transfers.filter(t => t.ip_type || t.ip_filing_date || ['ip_filed', 'ip_granted'].includes(t.stage));
  if (!ip.length) return track('ip', label, 'not_started', 'Not yet initiated');
  const granted = ip.find(t => t.stage === 'ip_granted' || t.ip_grant_date);
  if (granted) {
    return track('ip', label, isVerified(granted) ? 'done' : 'in_progress',
      isVerified(granted) ? 'Granted' : 'Granted — awaiting verification');
  }
  return track('ip', label, 'in_progress', 'Filed');
}

function techTransferTrack(transfers) {
  const label = 'Technology Transfer';
  if (!transfers.length) return track('tech_transfer', label, 'not_started', 'Not started');
  const latest = transfers[0];
  const text = TECH_TRANSFER_LABELS[latest.stage] || latest.stage;
  if (latest.status === 'terminated') return track('tech_transfer', label, 'attention', `${text} — terminated`);
  const transferred = ['licensed', 'deployed', 'adopted'].includes(latest.stage);
  if (!transferred) return track('tech_transfer', label, 'in_progress', text);
  return track('tech_transfer', label, isVerified(latest) ? 'done' : 'in_progress',
    isVerified(latest) ? text : `${text} — awaiting verification`);
}

function commercializationTrack(records) {
  const label = 'Commercialization';
  if (!records.length) return track('commercialization', label, 'not_started', 'Not started');
  const latest = records[0];
  const text = COMMERCIALIZATION_LABELS[latest.stage] || latest.stage;
  if (latest.stage === 'discontinued') return track('commercialization', label, 'attention', text);
  const launched = ['launched', 'scaled'].includes(latest.stage);
  if (!launched) return track('commercialization', label, 'in_progress', text);
  return track('commercialization', label, isVerified(latest) ? 'done' : 'in_progress',
    isVerified(latest) ? text : `${text} — awaiting verification`);
}

function policyTrack(policies) {
  const label = 'Policy Utilization';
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
  const { proposal = null, papers = [], conferences = [], publications = [], transfers = [], commercialization = [], policies = [] } = records;

  const implementation = implementationTrack(proposal, papers, today);
  const publicationTrack = !publications.length && records.publishedFlag
    ? track('publication', 'Publication', 'done', 'Published (flagged on the submission)', { count: 0 })
    : evidenced('publication', 'Publication', publications, {
      doneText: (v) => `Published${v.length > 1 ? ` (${v.length})` : ''}`,
      reportedText: 'Reported — awaiting verification',
      noneText: 'No publication recorded',
    });

  const tracks = [
    hearingTrack(proposal),
    implementation,
    inHouseReviewTrack(papers, implementation.state === 'done'),
    evidenced('conference', 'Conference Presentation', conferences, {
      doneText: (v) => `Presented${v.length > 1 ? ` (${v.length})` : ''}`,
      reportedText: 'Reported — awaiting verification',
      noneText: 'Not yet presented',
    }),
    publicationTrack,
    ipTrack(transfers),
    techTransferTrack(transfers),
    commercializationTrack(commercialization),
    policyTrack(policies),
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
