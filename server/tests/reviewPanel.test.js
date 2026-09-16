jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../repositories/reviewRepository', () => ({
  findSettings:                  jest.fn(),
  findMaxRound:                  jest.fn(),
  findPanelMembers:              jest.fn(),
  findProposalOwnerForConflict:  jest.fn(),
  findAssignableReviewers:       jest.fn(),
  findAuthorUserIds:             jest.fn(),
  findPanelMemberships:          jest.fn(),
}));
jest.mock('../repositories/rubricRepository', () => ({
  findActiveFor: jest.fn(),
  findCriteria:  jest.fn(),
}));

const reviewRepository = require('../repositories/reviewRepository');
const rubricRepository = require('../repositories/rubricRepository');
const {
  weightedTotal, bandedRecommendation,
  reviewSettings, activeRubric, currentRound, panelSummary, eligibleReviewers,
} = require('../utils/reviewPanel');

beforeEach(() => jest.clearAllMocks());

describe('weightedTotal', () => {
  it('is 100 when every criterion is scored at its maximum', () => {
    const criteria = [
      { id: 1, weight: 60, max_score: 5 },
      { id: 2, weight: 40, max_score: 5 },
    ];
    expect(weightedTotal(criteria, new Map([[1, 5], [2, 5]]))).toBe(100);
  });

  it('is 0 when every criterion is scored at zero', () => {
    const criteria = [{ id: 1, weight: 100, max_score: 5 }];
    expect(weightedTotal(criteria, new Map([[1, 0]]))).toBe(0);
  });

  it('keeps rubrics with different score ranges comparable', () => {
    // 4/5 and 8/10 are the same proportion, so each contributes 80% of its
    // weight — the whole reason the formula divides before weighting.
    const criteria = [
      { id: 1, weight: 50, max_score: 5 },
      { id: 2, weight: 50, max_score: 10 },
    ];
    expect(weightedTotal(criteria, new Map([[1, 4], [2, 8]]))).toBe(80);
  });

  it('weights criteria unequally, in proportion to their weight', () => {
    // Full marks on the 80-weight row, nothing on the 20-weight row.
    const criteria = [
      { id: 1, weight: 80, max_score: 5 },
      { id: 2, weight: 20, max_score: 5 },
    ];
    expect(weightedTotal(criteria, new Map([[1, 5], [2, 0]]))).toBe(80);
  });

  it('ignores a criterion with no score rather than counting it as zero', () => {
    // Route-level validation refuses a partial sheet; this only guarantees the
    // arithmetic does not silently invent a zero if one ever reaches here.
    const criteria = [
      { id: 1, weight: 50, max_score: 5 },
      { id: 2, weight: 50, max_score: 5 },
    ];
    expect(weightedTotal(criteria, new Map([[1, 5]]))).toBe(50);
  });

  it('rounds to two decimals', () => {
    const criteria = [{ id: 1, weight: 100, max_score: 3 }];
    expect(weightedTotal(criteria, new Map([[1, 1]]))).toBe(33.33);
  });
});

describe('bandedRecommendation', () => {
  const settings = { bandApprove: 80, bandRevise: 60 };

  it('suggests approve at or above the approve band', () => {
    expect(bandedRecommendation(80, settings)).toBe('approve');
    expect(bandedRecommendation(95.5, settings)).toBe('approve');
  });

  it('suggests revise between the two bands', () => {
    expect(bandedRecommendation(79.99, settings)).toBe('revise');
    expect(bandedRecommendation(60, settings)).toBe('revise');
  });

  it('suggests reject below the revise band', () => {
    expect(bandedRecommendation(59.99, settings)).toBe('reject');
    expect(bandedRecommendation(0, settings)).toBe('reject');
  });
});

describe('reviewSettings', () => {
  it('falls back to the documented defaults when nothing is stored', async () => {
    reviewRepository.findSettings.mockResolvedValue([]);
    expect(await reviewSettings()).toEqual({
      minReviewers: 2, blind: false, bandApprove: 80, bandRevise: 60,
    });
  });

  it('reads stored values over the defaults', async () => {
    reviewRepository.findSettings.mockResolvedValue([
      { setting_key: 'review_min_reviewers', setting_value: '3' },
      { setting_key: 'review_blind',         setting_value: 'true' },
      { setting_key: 'review_band_approve',  setting_value: '85' },
      { setting_key: 'review_band_revise',   setting_value: '55' },
    ]);
    expect(await reviewSettings()).toEqual({
      minReviewers: 3, blind: true, bandApprove: 85, bandRevise: 55,
    });
  });

  it('accepts "1" as well as "true" for the blind flag', async () => {
    reviewRepository.findSettings.mockResolvedValue([{ setting_key: 'review_blind', setting_value: '1' }]);
    expect((await reviewSettings()).blind).toBe(true);
  });

  it('ignores an unparseable stored value rather than yielding NaN', async () => {
    reviewRepository.findSettings.mockResolvedValue([
      { setting_key: 'review_min_reviewers', setting_value: 'lots' },
    ]);
    expect((await reviewSettings()).minReviewers).toBe(2);
  });

  it('clamps a negative reviewer minimum to zero', async () => {
    reviewRepository.findSettings.mockResolvedValue([
      { setting_key: 'review_min_reviewers', setting_value: '-4' },
    ]);
    expect((await reviewSettings()).minReviewers).toBe(0);
  });

  it('passes a transaction connection through to the lookup', async () => {
    const conn = {};
    reviewRepository.findSettings.mockResolvedValue([]);
    await reviewSettings(conn);
    expect(reviewRepository.findSettings).toHaveBeenCalledWith(conn);
  });
});

describe('activeRubric', () => {
  it('returns the rubric with its criteria attached', async () => {
    rubricRepository.findActiveFor.mockResolvedValue({ id: 1, name: 'Hearing', submission_type: 'proposal', version: 2 });
    rubricRepository.findCriteria.mockResolvedValue([{ id: 10, weight: 100, max_score: 5 }]);

    const r = await activeRubric('proposal');
    expect(r).toMatchObject({ id: 1, name: 'Hearing', version: 2 });
    expect(r.criteria).toHaveLength(1);
    expect(rubricRepository.findCriteria).toHaveBeenCalledWith(1, undefined);
  });

  it('returns null when the type has no active rubric, without asking for criteria', async () => {
    // A type with no active rubric is a supported state: the seeded instruments
    // ship as drafts until the RMEO confirms them.
    rubricRepository.findActiveFor.mockResolvedValue(undefined);
    expect(await activeRubric('complete_paper')).toBeNull();
    expect(rubricRepository.findCriteria).not.toHaveBeenCalled();
  });
});

describe('currentRound', () => {
  it('is 1 when no assignment exists for the stage yet', async () => {
    reviewRepository.findMaxRound.mockResolvedValue({ r: null });
    expect(await currentRound(13, 'proposal')).toBe(1);
  });

  it('is 1 when the proposal is unknown', async () => {
    reviewRepository.findMaxRound.mockResolvedValue(undefined);
    expect(await currentRound(999999, 'proposal')).toBe(1);
  });

  it('reports the highest round already recorded', async () => {
    reviewRepository.findMaxRound.mockResolvedValue({ r: 3 });
    expect(await currentRound(13, 'proposal')).toBe(3);
  });

  it('coerces the driver string form to a number', async () => {
    reviewRepository.findMaxRound.mockResolvedValue({ r: '2' });
    expect(await currentRound(13, 'proposal')).toBe(2);
  });
});

/**
 * Blind review is the point of the includeIdentities flag: a proponent may see
 * that their work was reviewed and, once decided, what it scored — but never by
 * whom. These tests pin that the identity fields are absent by default.
 */
describe('panelSummary', () => {
  const members = [
    { id: 1, reviewer_id: 21, status: 'submitted', due_date: '2026-09-01', coi_declared: 0,
      submitted_at: '2026-08-20', reviewer_name: 'A Reviewer', reviewer_email: 'a@evsu.edu.ph',
      review_id: 5, total_score: '80.00', recommendation: 'approve' },
    { id: 2, reviewer_id: 22, status: 'submitted', due_date: '2026-09-01', coi_declared: 0,
      submitted_at: '2026-08-21', reviewer_name: 'B Reviewer', reviewer_email: 'b@evsu.edu.ph',
      review_id: 6, total_score: '70.50', recommendation: 'revise' },
    { id: 3, reviewer_id: 23, status: 'pending', due_date: '2026-09-01', coi_declared: 1,
      submitted_at: null, reviewer_name: 'C Reviewer', reviewer_email: 'c@evsu.edu.ph',
      review_id: null, total_score: null, recommendation: null },
    { id: 4, reviewer_id: 24, status: 'declined', due_date: '2026-09-01', coi_declared: 0,
      submitted_at: null, reviewer_name: 'D Reviewer', reviewer_email: 'd@evsu.edu.ph',
      review_id: null, total_score: null, recommendation: null },
  ];

  it('averages only the submitted, scored sheets', async () => {
    reviewRepository.findPanelMembers.mockResolvedValue(members);
    const s = await panelSummary(13, 'proposal', 1, {});
    expect(s.panel_score).toBe(75.25);
    expect(s.submitted_count).toBe(2);
  });

  it('excludes a declined reviewer from the assigned count', async () => {
    reviewRepository.findPanelMembers.mockResolvedValue(members);
    expect((await panelSummary(13, 'proposal', 1, {})).assigned_count).toBe(3);
  });

  it('withholds reviewer identities by default', async () => {
    reviewRepository.findPanelMembers.mockResolvedValue(members);
    for (const r of (await panelSummary(13, 'proposal', 1, {})).reviewers) {
      expect(r).not.toHaveProperty('reviewer_id');
      expect(r).not.toHaveProperty('reviewer_name');
      expect(r).not.toHaveProperty('reviewer_email');
    }
  });

  it('includes identities only when the caller asks for them', async () => {
    reviewRepository.findPanelMembers.mockResolvedValue(members);
    const s = await panelSummary(13, 'proposal', 1, { includeIdentities: true });
    expect(s.reviewers[0]).toMatchObject({ reviewer_id: 21, reviewer_name: 'A Reviewer' });
  });

  it('normalises the driver decimal strings and the COI flag', async () => {
    reviewRepository.findPanelMembers.mockResolvedValue(members);
    const rs = (await panelSummary(13, 'proposal', 1, {})).reviewers;
    expect(rs[0].total_score).toBe(80);
    expect(rs[2].total_score).toBeNull();
    expect(rs[2].coi_declared).toBe(true);
    expect(rs[0].coi_declared).toBe(false);
  });

  it('has a null panel score when nothing is submitted yet', async () => {
    reviewRepository.findPanelMembers.mockResolvedValue([members[2]]);
    const s = await panelSummary(13, 'proposal', 1, {});
    expect(s.panel_score).toBeNull();
    expect(s.submitted_count).toBe(0);
  });

  it('handles an empty panel', async () => {
    reviewRepository.findPanelMembers.mockResolvedValue([]);
    expect(await panelSummary(13, 'proposal', 1, {}))
      .toMatchObject({ panel_score: null, submitted_count: 0, assigned_count: 0, reviewers: [] });
  });

  it('defaults its options argument', async () => {
    reviewRepository.findPanelMembers.mockResolvedValue([]);
    await expect(panelSummary(13, 'proposal', 1)).resolves.toBeDefined();
  });
});

describe('eligibleReviewers', () => {
  const OWNER_USER = 21, AUTHOR_USER = 22, CLEAN_SAME_DEPT = 23, CLEAN_OTHER_DEPT = 24;

  const seed = () => {
    reviewRepository.findProposalOwnerForConflict.mockResolvedValue({
      instructor_id: 34, owner_user_id: OWNER_USER, department_id: 3,
    });
    reviewRepository.findAssignableReviewers.mockResolvedValue([
      { id: OWNER_USER,       email: 'o@e', role: 'faculty',     name: 'Owner',  faculty_id: 34,   is_mentor: 1, department_id: 3,    department: 'CS' },
      { id: AUTHOR_USER,      email: 'a@e', role: 'faculty',     name: 'Author', faculty_id: 35,   is_mentor: 1, department_id: 3,    department: 'CS' },
      { id: CLEAN_SAME_DEPT,  email: 's@e', role: 'faculty',     name: 'Same',   faculty_id: 36,   is_mentor: 1, department_id: 3,    department: 'CS' },
      { id: CLEAN_OTHER_DEPT, email: 'c@e', role: 'coordinator', name: 'Coord',  faculty_id: null, is_mentor: 0, department_id: null, department: null },
    ]);
    reviewRepository.findAuthorUserIds.mockResolvedValue([{ user_id: AUTHOR_USER }]);
    reviewRepository.findPanelMemberships.mockResolvedValue([]);
  };

  it('flags the proponent as a hard conflict', async () => {
    seed();
    const r = (await eligibleReviewers(13)).find(x => x.id === OWNER_USER);
    expect(r.conflict).toBe(true);
    expect(r.conflict_reason).toBe('Proponent of this submission');
  });

  it('flags a listed author as a hard conflict', async () => {
    seed();
    const r = (await eligibleReviewers(13)).find(x => x.id === AUTHOR_USER);
    expect(r.conflict).toBe(true);
    expect(r.conflict_reason).toBe('Listed as an author');
  });

  it('surfaces same-department as a soft conflict, not a refusal', async () => {
    // A small campus cannot always staff a panel from outside the department;
    // that judgement belongs to the chair, so this is surfaced, not enforced.
    seed();
    const r = (await eligibleReviewers(13)).find(x => x.id === CLEAN_SAME_DEPT);
    expect(r.conflict).toBe(false);
    expect(r.conflict_reason).toBeNull();
    expect(r.same_department).toBe(true);
  });

  it('does not double-flag a hard conflict as same-department', async () => {
    seed();
    const rs = await eligibleReviewers(13);
    for (const id of [OWNER_USER, AUTHOR_USER]) {
      expect(rs.find(x => x.id === id).same_department).toBe(false);
    }
  });

  it('leaves an unrelated reviewer clean and normalises is_mentor', async () => {
    seed();
    const r = (await eligibleReviewers(13)).find(x => x.id === CLEAN_OTHER_DEPT);
    expect(r).toMatchObject({ conflict: false, conflict_reason: null, same_department: false, is_mentor: false });
  });

  it('does not treat a null department as matching the proposal', async () => {
    seed();
    reviewRepository.findProposalOwnerForConflict.mockResolvedValue({
      instructor_id: 34, owner_user_id: OWNER_USER, department_id: null,
    });
    for (const r of await eligibleReviewers(13)) expect(r.same_department).toBe(false);
  });

  it('returns null for a proposal that does not exist or is soft-deleted', async () => {
    reviewRepository.findProposalOwnerForConflict.mockResolvedValue(undefined);
    expect(await eligibleReviewers(999999)).toBeNull();
    expect(reviewRepository.findAssignableReviewers).not.toHaveBeenCalled();
  });
});

/**
 * Panel membership (075): a reviewer is filed under a cluster *and* a track,
 * and assignment confirms them against the track the submission is already on.
 */
describe('eligibleReviewers — panel membership', () => {
  const BOTH = 31, HEARING_ONLY = 32, OTHER_CLUSTER = 33, UNCLASSIFIED = 34;
  const EDUCATION = 'Education, Humanities and the Arts';
  const STEM = 'Science, Technology, Engineering, Agri-Fisheries and Mathematics';

  const seed = (cluster = EDUCATION) => {
    reviewRepository.findProposalOwnerForConflict.mockResolvedValue({
      instructor_id: 34, owner_user_id: 99, department_id: 3, research_cluster: cluster,
    });
    reviewRepository.findAssignableReviewers.mockResolvedValue(
      [BOTH, HEARING_ONLY, OTHER_CLUSTER, UNCLASSIFIED].map(id => ({
        id, email: `${id}@e`, role: 'faculty', name: `R${id}`,
        faculty_id: id, is_mentor: 1, department_id: 9, department: 'CS',
      }))
    );
    reviewRepository.findAuthorUserIds.mockResolvedValue([]);
    reviewRepository.findPanelMemberships.mockResolvedValue([
      { user_id: BOTH,          track: 'in_house', cluster: EDUCATION },
      { user_id: BOTH,          track: 'hearing',  cluster: EDUCATION },
      { user_id: HEARING_ONLY,  track: 'hearing',  cluster: EDUCATION },
      { user_id: OTHER_CLUSTER, track: 'in_house', cluster: STEM },
    ]);
  };

  const find = (rows, id) => rows.find(r => r.id === id);

  it('confirms a reviewer who serves the proposal\'s cluster on both tracks', async () => {
    seed();
    const r = find(await eligibleReviewers(13, 'in_house_review'), BOTH);
    expect(r).toMatchObject({
      track_eligible: true, cluster_match: true, cluster_dual_track: true,
      serves_in_house: true, serves_hearing: true, cluster_mismatch: false,
    });
  });

  it('refuses a reviewer not cleared for the track the submission is on', async () => {
    // Cleared for Hearing only, but this is a complete paper at In-House.
    seed();
    const r = find(await eligibleReviewers(13, 'in_house_review'), HEARING_ONLY);
    expect(r.track_eligible).toBe(false);
    expect(r.cluster_dual_track).toBe(false);
  });

  it('accepts that same reviewer on the track they do serve', async () => {
    seed();
    const r = find(await eligibleReviewers(13, 'research_hearing'), HEARING_ONLY);
    expect(r.track_eligible).toBe(true);
  });

  it('surfaces a cluster mismatch without refusing it', async () => {
    // A thin cluster cannot always staff its own panel — the chair decides.
    seed();
    const r = find(await eligibleReviewers(13, 'in_house_review'), OTHER_CLUSTER);
    expect(r).toMatchObject({ track_eligible: true, cluster_match: false, cluster_mismatch: true });
  });

  it('treats a reviewer with no membership as unclassified, not barred', async () => {
    // Otherwise migration 075 would empty every panel on the day it ran.
    seed();
    const r = find(await eligibleReviewers(13, 'in_house_review'), UNCLASSIFIED);
    expect(r).toMatchObject({
      panel_unclassified: true, track_eligible: true, cluster_mismatch: false, cluster_match: false,
    });
  });

  it('matches clusters free of case and padding', async () => {
    seed(`  ${EDUCATION.toUpperCase()}  `);
    const r = find(await eligibleReviewers(13, 'in_house_review'), BOTH);
    expect(r.cluster_match).toBe(true);
    expect(r.cluster_dual_track).toBe(true);
  });

  it('flags no mismatch at all when the proposal has no cluster recorded', async () => {
    seed(null);
    for (const r of await eligibleReviewers(13, 'in_house_review')) {
      expect(r.cluster_mismatch).toBe(false);
      expect(r.cluster_dual_track).toBe(false);
    }
  });

  it('does not gate on a track when no stage is given', async () => {
    seed();
    const r = find(await eligibleReviewers(13), HEARING_ONLY);
    expect(r.track_eligible).toBe(true);
  });

  it('reports the clusters and tracks a reviewer is filed under', async () => {
    seed();
    const r = find(await eligibleReviewers(13, 'in_house_review'), BOTH);
    expect(r.panel_clusters).toEqual([EDUCATION]);
    expect(r.panel_tracks.sort()).toEqual(['hearing', 'in_house']);
  });
});
