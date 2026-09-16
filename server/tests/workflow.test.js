const { canTransition, resolveTarget, STAGE_STATUS } = require('../constants/workflow');

describe('workflow.canTransition', () => {
  test('rejects draft -> completed (previously allowed with no guard)', () => {
    expect(canTransition('proposal', 'draft', 'completed')).toBe(false);
  });

  test('allows the full proposal happy path in order', () => {
    expect(canTransition('proposal', 'draft', 'submitted')).toBe(true);
    expect(canTransition('proposal', 'submitted', 'research_hearing')).toBe(true);
    expect(canTransition('proposal', 'research_hearing', 'approved')).toBe(true);
    expect(canTransition('proposal', 'approved', 'ongoing')).toBe(true);
    expect(canTransition('proposal', 'ongoing', 'completed')).toBe(true);
  });

  test('rejects the wrong track: in_house_review for a proposal', () => {
    expect(canTransition('proposal', 'submitted', 'in_house_review')).toBe(false);
  });

  test('rejects the wrong track: research_hearing for a complete paper', () => {
    expect(canTransition('complete_paper', 'submitted', 'research_hearing')).toBe(false);
  });

  test('allows the complete paper happy path in order: acceptance completes it', () => {
    expect(canTransition('complete_paper', 'submitted', 'in_house_review')).toBe(true);
    expect(canTransition('complete_paper', 'in_house_review', 'completed')).toBe(true);
    expect(resolveTarget('approve', 'complete_paper')).toBe('completed');
    expect(resolveTarget('approve', 'proposal')).toBe('approved');
    // no implementation phase after an accepted paper
    expect(canTransition('complete_paper', 'in_house_review', 'approved')).toBe(false);
    expect(canTransition('complete_paper', 'completed', 'ongoing')).toBe(false);
  });

  test('hearing completed is an optional step before the outcome', () => {
    expect(resolveTarget('complete_review', 'proposal')).toBe('review_completed');
    expect(canTransition('proposal', 'research_hearing', 'review_completed')).toBe(true);
    expect(canTransition('proposal', 'review_completed', 'approved')).toBe(true);
    expect(canTransition('complete_paper', 'review_completed', 'completed')).toBe(true);
    expect(canTransition('proposal', 'submitted', 'review_completed')).toBe(false);
    // a proposal is still only completed after implementation
    expect(canTransition('proposal', 'review_completed', 'completed')).toBe(false);
  });

  test('a proposal can be deferred and heard again; a paper cannot be deferred', () => {
    expect(resolveTarget('defer', 'proposal')).toBe('deferred');
    expect(canTransition('proposal', 'research_hearing', 'deferred')).toBe(true);
    expect(canTransition('proposal', 'deferred', 'research_hearing')).toBe(true);
    expect(canTransition('proposal', 'deferred', 'approved')).toBe(false);
    expect(canTransition('complete_paper', 'in_house_review', 'deferred')).toBe(false);
  });

  test('ongoing research can be suspended, resumed or terminated', () => {
    expect(resolveTarget('suspend', 'proposal')).toBe('suspended');
    expect(canTransition('proposal', 'ongoing', 'suspended')).toBe(true);
    expect(canTransition('proposal', 'suspended', 'ongoing')).toBe(true);
    expect(canTransition('proposal', 'suspended', 'terminated')).toBe(true);
    expect(canTransition('proposal', 'approved', 'terminated')).toBe(true);
    expect(canTransition('proposal', 'suspended', 'completed')).toBe(false);
    expect(canTransition('proposal', 'terminated', 'ongoing')).toBe(false);
    expect(canTransition('complete_paper', 'completed', 'suspended')).toBe(false);
  });

  test('Not Approved is a recordable outcome at the hearing', () => {
    expect(resolveTarget('reject', 'proposal')).toBe('rejected');
    expect(canTransition('proposal', 'research_hearing', 'rejected')).toBe(true);
    expect(canTransition('complete_paper', 'in_house_review', 'rejected')).toBe(true);
  });

  test('completed is terminal', () => {
    expect(canTransition('proposal', 'completed', 'ongoing')).toBe(false);
    expect(canTransition('proposal', 'completed', 'approved')).toBe(false);
  });

  test('a rejection reopens only to revision, never back into the queue', () => {
    expect(canTransition('proposal', 'rejected', 'revision')).toBe(true);
    expect(canTransition('proposal', 'rejected', 'submitted')).toBe(false);
    expect(canTransition('proposal', 'rejected', 'approved')).toBe(false);
    expect(canTransition('proposal', 'rejected', 'research_hearing')).toBe(false);
  });

  test('the reopen action resolves to revision for both tracks', () => {
    expect(resolveTarget('reopen', 'proposal')).toBe('revision');
    expect(resolveTarget('reopen', 'complete_paper')).toBe('revision');
  });

  test('a submission can be sent back or rejected before a hearing is convened', () => {
    expect(canTransition('proposal', 'submitted', 'revision')).toBe(true);
    expect(canTransition('proposal', 'submitted', 'rejected')).toBe(true);
  });

  test('approving still requires an actual hearing', () => {
    expect(canTransition('proposal', 'submitted', 'approved')).toBe(false);
    expect(canTransition('complete_paper', 'submitted', 'approved')).toBe(false);
  });

  test('approved work cannot be completed without first going ongoing', () => {
    expect(canTransition('proposal', 'approved', 'completed')).toBe(false);
  });

  test('a resubmitted revision may re-enter its own review stage', () => {
    expect(canTransition('proposal', 'revision', 'research_hearing')).toBe(true);
    expect(canTransition('complete_paper', 'revision', 'in_house_review')).toBe(true);
    // ...but never the other track's stage
    expect(canTransition('proposal', 'revision', 'in_house_review')).toBe(false);
    expect(canTransition('complete_paper', 'revision', 'research_hearing')).toBe(false);
  });

  test('a revision from a never-reviewed submission still goes to submitted', () => {
    expect(canTransition('proposal', 'revision', 'submitted')).toBe(true);
  });
});

describe('workflow.resolveTarget', () => {
  test('start_review resolves per submission_type', () => {
    expect(resolveTarget('start_review', 'proposal')).toBe('research_hearing');
    expect(resolveTarget('start_review', 'complete_paper')).toBe('in_house_review');
  });

  test('unknown action resolves to null', () => {
    expect(resolveTarget('not_a_real_action', 'proposal')).toBe(null);
  });
});

describe('workflow.STAGE_STATUS', () => {
  test('every stage maps to exactly one legacy status value', () => {
    const legacyStatuses = ['draft', 'submitted', 'under_review', 'approved', 'rejected', 'revision', 'ongoing', 'completed', 'suspended', 'terminated'];
    Object.values(STAGE_STATUS).forEach(status => {
      expect(legacyStatuses).toContain(status);
    });
  });

  test('both review stages, and the stages awaiting an outcome, map to the legacy under_review status', () => {
    expect(STAGE_STATUS.research_hearing).toBe('under_review');
    expect(STAGE_STATUS.in_house_review).toBe('under_review');
    expect(STAGE_STATUS.review_completed).toBe('under_review');
    expect(STAGE_STATUS.deferred).toBe('under_review');
  });
});
