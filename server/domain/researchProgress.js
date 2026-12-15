const { percent } = require('../core/analytics');

/**
 * Research Progress — the dashboard's view of how far the proposals presented
 * at the Research Hearing have travelled.
 *
 *   Presented at the Hearing  the base: every proposal that reached the Hearing
 *   % Completed               those with a complete paper ORME accepted ÷ base
 *                             × 100 — a paper still Saved or in In-House Review
 *                             does not count yet
 *   % Presented at Conference those later presented at a conference ÷ base × 100;
 *                             a talk on the paper counts once the paper is accepted
 *
 * Only a proposal's current stage is stored, so "reached the Hearing" means it
 * sits at the Hearing or at any stage that comes after one.
 */
const HEARING_REACHED_STAGES = [
  'research_hearing', 'review_completed', 'deferred',
  'approved', 'ongoing', 'suspended', 'terminated', 'completed', 'rejected',
];

/**
 * A complete paper belongs to a hearing proposal through its explicit link
 * (parent_proposal_id) or, when it has none, through the same presenter.
 * `paper` and `proposal` are table aliases from server code, never request input.
 */
function paperOfProposalSql(paper, proposal) {
  return `(${paper}.parent_proposal_id = ${proposal}.id OR (
    ${paper}.parent_proposal_id IS NULL
    AND NULLIF(TRIM(${proposal}.presenter_name), '') IS NOT NULL
    AND TRIM(${paper}.presenter_name) = TRIM(${proposal}.presenter_name)
  ))`;
}

/**
 * The same match, limited to a complete paper ORME has accepted (stage or
 * status completed), as the Complete Papers tab and the dashboard tile count it.
 */
function acceptedPaperOfProposalSql(paper, proposal) {
  return `(${paper}.submission_type = 'complete_paper'
    AND (${paper}.stage = 'completed' OR ${paper}.status = 'completed')
    AND ${paperOfProposalSql(paper, proposal)})`;
}

/** Turn the repository's counts into the figures the dashboard shows. */
function summarizeResearchProgress(row = {}) {
  const presented = Number(row.presented_at_hearing) || 0;
  const completed = Number(row.completed) || 0;
  const conference = Number(row.presented_at_conference) || 0;
  return {
    presented_at_hearing: presented,
    completed,
    completed_percent: percent(completed, presented),
    presented_at_conference: conference,
    conference_percent: percent(conference, presented),
  };
}

module.exports = { HEARING_REACHED_STAGES, paperOfProposalSql, acceptedPaperOfProposalSql, summarizeResearchProgress };
