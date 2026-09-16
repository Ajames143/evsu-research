const reviewRepository = require('../repositories/reviewRepository');
const rubricRepository = require('../repositories/rubricRepository');
const { TRACK_BY_STAGE } = require('../constants/panelTracks');

/**
 * Shared logic for the scored evaluation instrument (docs/review-rubric-spec.md).
 *
 * The rule this file exists to keep in one place: a *scored review* is one
 * assigned reviewer's score sheet and moves nothing, while a *panel decision*
 * is the chair's and is the only thing that changes a proposal's stage. Scores
 * feed the decision; they never make it.
 */

const DEFAULT_SETTINGS = {
  review_min_reviewers: 2,
  review_blind:         false,
  review_band_approve:  80,
  review_band_revise:   60,
};

/** The review settings, falling back to the documented defaults when unset. */
async function reviewSettings(conn) {
  const rows = await reviewRepository.findSettings(conn);
  const raw = Object.fromEntries(rows.map(r => [r.setting_key, r.setting_value]));
  const num = (k) => {
    const v = Number(raw[k]);
    return Number.isFinite(v) ? v : DEFAULT_SETTINGS[k];
  };
  return {
    minReviewers: Math.max(0, num('review_min_reviewers')),
    blind:        raw.review_blind === 'true' || raw.review_blind === '1',
    bandApprove:  num('review_band_approve'),
    bandRevise:   num('review_band_revise'),
  };
}

/**
 * The active rubric for a submission type, with its criteria, or null.
 *
 * A type with no active rubric is a supported state, not an error: the seeded
 * instruments ship as drafts until the RMEO confirms the criteria, and until
 * then the chair simply decides without a score sheet, exactly as before.
 */
async function activeRubric(submissionType, conn) {
  const rubric = await rubricRepository.findActiveFor(submissionType, conn);
  if (!rubric) return null;

  const criteria = await rubricRepository.findCriteria(rubric.id, conn);
  return { ...rubric, criteria };
}

/**
 * Weighted percentage for one score sheet, 0..100.
 *
 * Dividing by max_score before applying the weight is what keeps rubrics with
 * different score ranges comparable — a 4/5 and an 8/10 both contribute 80% of
 * their criterion's weight.
 *
 * @param {Array<{id:number, weight:number, max_score:number}>} criteria
 * @param {Map<number, number>} scoreByCriterion
 */
function weightedTotal(criteria, scoreByCriterion) {
  const total = criteria.reduce((sum, c) => {
    const score = scoreByCriterion.get(c.id);
    if (score === undefined) return sum;
    return sum + (score / Number(c.max_score)) * Number(c.weight);
  }, 0);
  return Math.round(total * 100) / 100;
}

/** The recommendation the score bands suggest. Advisory — the chair is free. */
function bandedRecommendation(totalScore, settings) {
  if (totalScore >= settings.bandApprove) return 'approve';
  if (totalScore >= settings.bandRevise)  return 'revise';
  return 'reject';
}

/**
 * The round a proposal is currently on for a stage.
 *
 * The revision loop returns a proposal to the *same* review stage, so a
 * second pass needs its own assignment rows. The round is one past the
 * highest already recorded for that stage.
 */
async function currentRound(proposalId, stage, conn) {
  const row = await reviewRepository.findMaxRound(proposalId, stage, conn);
  return Number(row?.r) || 1;
}

/**
 * The panel as it stands for one proposal/stage/round: the roster, each
 * reviewer's state, and the aggregate.
 *
 * `includeIdentities` is false for anyone who is not admin or coordinator —
 * a proponent may see that their work was reviewed and, once decided, what it
 * scored, but never by whom.
 */
async function panelSummary(proposalId, stage, round, { includeIdentities = false } = {}, conn) {
  const members = await reviewRepository.findPanelMembers(proposalId, stage, round, conn);

  const submitted = members.filter(m => m.status === 'submitted' && m.total_score !== null);
  const panelScore = submitted.length
    ? Math.round((submitted.reduce((s, m) => s + Number(m.total_score), 0) / submitted.length) * 100) / 100
    : null;

  return {
    stage,
    round,
    panel_score: panelScore,
    submitted_count: submitted.length,
    assigned_count: members.filter(m => m.status !== 'declined').length,
    reviewers: members.map(m => ({
      assignment_id: m.id,
      status: m.status,
      due_date: m.due_date,
      coi_declared: !!m.coi_declared,
      submitted_at: m.submitted_at,
      total_score: m.total_score === null ? null : Number(m.total_score),
      recommendation: m.recommendation,
      ...(includeIdentities
        ? { reviewer_id: m.reviewer_id, reviewer_name: m.reviewer_name, reviewer_email: m.reviewer_email }
        : {}),
    })),
  };
}

/** Clusters are matched by label, so compare them free of case and padding. */
const normaliseCluster = (value) => {
  const text = String(value ?? '').trim().toLowerCase();
  return text || null;
};

/**
 * Users who may be assigned to review, with the conflicts the system can
 * actually prove flagged and their panel membership resolved.
 *
 * Three separate judgements, deliberately weighted differently:
 *
 * - A hard conflict — the proponent, or a listed author — is refused at
 *   assignment time.
 * - Track eligibility is also refused: a reviewer cleared only for Hearing
 *   has no business scoring an In-House paper. The one exception is a
 *   reviewer with no membership recorded at all, who is treated as
 *   unclassified rather than barred — otherwise migration 075 would empty
 *   every panel in the system on the day it ran.
 * - Cluster match and same-department are only surfaced. A small campus
 *   cannot always staff a panel from inside one cluster, and that judgement
 *   belongs to the chair, not the software.
 *
 * @param {number} proposalId
 * @param {string} [stage] the review stage the panel is being seated for;
 *   its track is what membership is checked against.
 */
async function eligibleReviewers(proposalId, stage, conn) {
  const proposal = await reviewRepository.findProposalOwnerForConflict(proposalId, conn);
  if (!proposal) return null;

  const rows = await reviewRepository.findAssignableReviewers(conn);

  const authors = await reviewRepository.findAuthorUserIds(proposalId, conn);
  const authorUserIds = new Set(authors.map(a => a.user_id));

  const track = TRACK_BY_STAGE[stage] || null;
  const proposalCluster = normaliseCluster(proposal.research_cluster);

  // (cluster, track) pairs per reviewer — the pair is what confirms a reviewer
  // serves *this* cluster on *both* tracks, rather than each in isolation.
  const memberships = await reviewRepository.findPanelMemberships(conn);
  const byUser = new Map();
  for (const m of memberships) {
    if (!byUser.has(m.user_id)) {
      byUser.set(m.user_id, { clusters: new Set(), tracks: new Set(), pairs: new Set() });
    }
    const entry = byUser.get(m.user_id);
    entry.clusters.add(m.cluster);
    entry.tracks.add(m.track);
    entry.pairs.add(`${normaliseCluster(m.cluster)}::${m.track}`);
  }

  return rows.map(u => {
    const isOwner  = u.id === proposal.owner_user_id;
    const isAuthor = authorUserIds.has(u.id);

    const panel    = byUser.get(u.id);
    const clusters = panel ? [...panel.clusters] : [];
    const tracks   = panel ? [...panel.tracks]   : [];
    const pairs    = panel ? panel.pairs : new Set();

    const unclassified = clusters.length === 0;
    const trackEligible = unclassified || track === null || tracks.includes(track);

    const clusterMatch = proposalCluster !== null &&
      clusters.some(c => normaliseCluster(c) === proposalCluster);

    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      department: u.department,
      is_mentor: !!u.is_mentor,
      // Hard: provable conflict, refused at assignment time.
      conflict: isOwner || isAuthor,
      conflict_reason: isOwner ? 'Proponent of this submission'
        : isAuthor ? 'Listed as an author'
        : null,
      // Panel membership (075).
      panel_clusters: clusters,
      panel_tracks: tracks,
      panel_unclassified: unclassified,
      serves_in_house: tracks.includes('in_house'),
      serves_hearing:  tracks.includes('hearing'),
      // Hard: cleared for the track this submission is already on.
      track_eligible: trackEligible,
      // Confirmation the chair asked for: serves the proposal's own cluster on
      // both tracks, not merely both tracks somewhere.
      cluster_dual_track: proposalCluster !== null &&
        pairs.has(`${proposalCluster}::in_house`) && pairs.has(`${proposalCluster}::hearing`),
      // Soft: surfaced for the chair to weigh, not enforced.
      cluster_match: clusterMatch,
      cluster_mismatch: proposalCluster !== null && !unclassified && !clusterMatch,
      same_department: !isOwner && !isAuthor && u.department_id != null &&
        u.department_id === proposal.department_id,
    };
  });
}

module.exports = {
  reviewSettings,
  activeRubric,
  weightedTotal,
  bandedRecommendation,
  currentRound,
  panelSummary,
  eligibleReviewers,
};
