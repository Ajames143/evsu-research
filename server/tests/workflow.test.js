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

  test('allows the complete paper happy path in order', () => {
    expect(canTransition('complete_paper', 'submitted', 'in_house_review')).toBe(true);
    expect(canTransition('complete_paper', 'in_house_review', 'approved')).toBe(true);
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
    const legacyStatuses = ['draft', 'submitted', 'under_review', 'approved', 'rejected', 'revision', 'ongoing', 'completed'];
    Object.values(STAGE_STATUS).forEach(status => {
      expect(legacyStatuses).toContain(status);
    });
  });

  test('both review stages map to the legacy under_review status', () => {
    expect(STAGE_STATUS.research_hearing).toBe('under_review');
    expect(STAGE_STATUS.in_house_review).toBe('under_review');
  });
});
