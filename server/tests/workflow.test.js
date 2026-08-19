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

  test('terminal stages have no outgoing transitions', () => {
    expect(canTransition('proposal', 'completed', 'ongoing')).toBe(false);
    expect(canTransition('proposal', 'rejected', 'submitted')).toBe(false);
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
