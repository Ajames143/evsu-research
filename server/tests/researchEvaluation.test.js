jest.mock('../repositories/verificationRepository', () => ({}));
jest.mock('../repositories/categoryRepository', () => ({}));
jest.mock('../repositories/proposalRepository', () => ({
  findProgressStateForUpdate: jest.fn(),
  findDetail: jest.fn(),
  findAuthorship: jest.fn(),
}));
jest.mock('../repositories/researchEvaluationRepository', () => ({
  addEvaluation: jest.fn(),
  findHistory: jest.fn(),
  findLatestForUpdate: jest.fn(),
  findForUpdate: jest.fn(),
  updateEvaluation: jest.fn(),
  saveResponse: jest.fn(),
  resolve: jest.fn(),
}));
jest.mock('../services/proposalAccess', () => ({ assertMayReadProposal: jest.fn() }));
jest.mock('../services/proposalService', () => ({ checkSubmissionReadiness: jest.fn() }));
jest.mock('../data/transaction', () => ({ withTransaction: fn => fn('transaction') }));
jest.mock('../services/notificationService', () => ({ notify: jest.fn() }));

const proposals = require('../repositories/proposalRepository');
const evaluations = require('../repositories/researchEvaluationRepository');
const notifications = require('../services/notificationService');
const { evaluate, editEvaluation, listForProposal, respond, resolve } = require('../services/researchEvaluationService');
const { followUpState, evaluationFilters, canEditEvaluation } = require('../domain/evaluationFollowUp');

const officer = { id: 85, role: 'monitoring_viewer', email: 'officer@example.com' };
const author = { id: 42, role: 'faculty', instructor_id: 7, email: 'author@example.com' };
const future = '2999-01-31';

beforeEach(() => {
  jest.resetAllMocks();
  proposals.findProgressStateForUpdate.mockResolvedValue({ id: 12 });
  proposals.findDetail.mockResolvedValue({ id: 12, author_user_id: 42, title: 'Research Project' });
  proposals.findAuthorship.mockResolvedValue(null);
  evaluations.addEvaluation.mockResolvedValue(3);
});

describe('officer project evaluation', () => {
  const request = { result: 'needs_follow_up', findings: '  Attach the updated report.  ', follow_up_due: future };

  it('records the finding with its due date and notifies the faculty member', async () => {
    await expect(evaluate(12, request, officer)).resolves.toEqual({
      id: 3, result: 'needs_follow_up', findings: 'Attach the updated report.', follow_up_due: future,
    });
    expect(evaluations.addEvaluation).toHaveBeenCalledWith(
      12, 85, 'needs_follow_up', 'Attach the updated report.', future, 'transaction',
    );
    expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({
      userId: 42, link: '/research/12?tab=evaluations', message: expect.stringContaining(`Respond by ${future}`),
    }));
  });

  it('needs no due date for a compliant finding', async () => {
    await evaluate(12, { result: 'compliant', findings: 'All in order.', follow_up_due: future }, officer);
    expect(evaluations.addEvaluation).toHaveBeenCalledWith(12, 85, 'compliant', 'All in order.', null, 'transaction');
  });

  it.each([undefined, '', 'next week', '2000-01-01'])('rejects a follow-up due date of %p', async follow_up_due => {
    await expect(evaluate(12, { ...request, follow_up_due }, officer)).rejects.toThrow(/due date/);
    expect(evaluations.addEvaluation).not.toHaveBeenCalled();
  });

  it('rejects an officer who is also an author', async () => {
    proposals.findAuthorship.mockResolvedValue({ id: 4 });
    await expect(evaluate(12, request, officer)).rejects.toThrow('You cannot evaluate research you authored.');
    expect(evaluations.addEvaluation).not.toHaveBeenCalled();
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it.each([
    ['completed', { stage: 'completed', display_stage: 'completed' }],
    ['presented', { stage: 'draft', display_stage: 'presented' }],
    ['published', { stage: 'review_completed', display_stage: 'published' }],
  ])('refuses to evaluate a %s complete paper', async (_label, stages) => {
    proposals.findDetail.mockResolvedValue({ id: 12, author_user_id: 42, title: 'Paper', submission_type: 'complete_paper', ...stages });
    await expect(evaluate(12, request, officer)).rejects.toThrow('already completed');
    expect(evaluations.addEvaluation).not.toHaveBeenCalled();
  });

  it('still evaluates a completed proposal', async () => {
    proposals.findDetail.mockResolvedValue({ id: 12, author_user_id: 42, title: 'Project', submission_type: 'proposal', stage: 'completed', display_stage: 'completed' });
    await evaluate(12, request, officer);
    expect(evaluations.addEvaluation).toHaveBeenCalled();
  });

  it('rejects unrecognized findings and blank remarks before writing', async () => {
    await expect(evaluate(12, { ...request, result: 'approved' }, officer)).rejects.toThrow('Choose a compliance finding.');
    await expect(evaluate(12, { ...request, findings: '   ' }, officer)).rejects.toThrow('Enter findings');
    expect(evaluations.addEvaluation).not.toHaveBeenCalled();
  });
});

describe('follow-up state', () => {
  const today = '2026-12-12';
  it.each([
    [{ result: 'compliant' }, null],
    [{ result: 'needs_follow_up', follow_up_due: '2026-12-20' }, 'open'],
    [{ result: 'non_compliant', follow_up_due: '2026-12-01' }, 'overdue'],
    [{ result: 'non_compliant', follow_up_due: null }, 'open'],
    [{ result: 'needs_follow_up', follow_up_due: '2026-12-01', responded_at: '2026-12-02' }, 'responded'],
    [{ result: 'needs_follow_up', responded_at: '2026-12-02', resolved_at: '2026-12-03' }, 'resolved'],
  ])('%o is %p', (evaluation, state) => {
    expect(followUpState(evaluation, today)).toBe(state);
  });

  it('builds list filters only from known values', () => {
    expect(evaluationFilters({ finding: 'non_compliant', follow_up: 'overdue' }).map(f => f.params)).toEqual([['non_compliant'], ['overdue']]);
    expect(evaluationFilters({ follow_up: 'unresolved' })[0].params).toEqual([]);
    expect(evaluationFilters({ finding: "x' OR 1=1", follow_up: 'bogus' })).toEqual([]);
  });
});

describe('researcher view and response', () => {
  const open = { id: 9, evaluator_id: 85, result: 'needs_follow_up', follow_up_due: future, resolved_at: null };

  it('shows evaluations and lets an author answer only the latest open follow-up', async () => {
    proposals.findAuthorship.mockResolvedValue({ id: 1 });
    evaluations.findHistory.mockResolvedValue([
      { id: 9, result: 'needs_follow_up', follow_up_due: future },
      { id: 5, result: 'non_compliant', follow_up_due: '2000-01-01' },
    ]);
    const { evaluations: rows } = await listForProposal(12, author);
    expect(rows.map(r => [r.id, r.follow_up_state, r.can_respond])).toEqual([[9, 'open', true], [5, 'overdue', false]]);
  });

  it('saves the response and tells the evaluating officer', async () => {
    evaluations.findLatestForUpdate.mockResolvedValue(open);
    await respond(12, 9, { response: ' Report attached. ' }, author);
    expect(evaluations.saveResponse).toHaveBeenCalledWith(9, 42, 'Report attached.', 'transaction');
    expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({
      userId: 85, link: '/monitoring/projects/12#evaluation-9',
    }));
  });

  it('refuses a non-author, an older evaluation and a resolved follow-up', async () => {
    const stranger = { id: 50, role: 'faculty', instructor_id: 99, email: 'x@example.com' };
    await expect(respond(12, 9, { response: 'Hi' }, stranger)).rejects.toMatchObject({ status: 403 });

    evaluations.findLatestForUpdate.mockResolvedValue({ ...open, id: 10 });
    await expect(respond(12, 9, { response: 'Hi' }, author)).rejects.toMatchObject({ status: 409 });

    evaluations.findLatestForUpdate.mockResolvedValue({ ...open, resolved_at: '2026-12-01' });
    await expect(respond(12, 9, { response: 'Hi' }, author)).rejects.toMatchObject({ status: 409 });
    expect(evaluations.saveResponse).not.toHaveBeenCalled();
  });
});

describe('officer resolution', () => {
  it('closes the follow-up and tells the researcher', async () => {
    evaluations.findLatestForUpdate.mockResolvedValue({ id: 9, result: 'non_compliant', resolved_at: null });
    await resolve(12, 9, { note: ' Thanks, received. ' }, officer);
    expect(evaluations.resolve).toHaveBeenCalledWith(9, 85, 'Thanks, received.', 'transaction');
    expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ userId: 42, title: 'Monitoring follow-up resolved' }));
  });

  it('refuses to resolve a compliant evaluation', async () => {
    evaluations.findLatestForUpdate.mockResolvedValue({ id: 9, result: 'compliant', resolved_at: null });
    await expect(resolve(12, 9, {}, officer)).rejects.toThrow('did not ask for a follow-up');
    expect(evaluations.resolve).not.toHaveBeenCalled();
  });
});

describe('correcting an evaluation', () => {
  const justNow = () => new Date(Date.now() - 60 * 1000).toISOString();
  const saved = over => ({
    id: 9, proposal_id: 12, evaluator_id: 85, result: 'compliant', findings: 'Old text', follow_up_due: null,
    evaluated_at: justNow(), responded_at: null, resolved_at: null, ...over,
  });
  const change = { result: 'needs_follow_up', findings: ' Missing annex. ', follow_up_due: future };

  it('lets the evaluating officer correct it and keeps the old values for the audit log', async () => {
    evaluations.findForUpdate.mockResolvedValue(saved());
    evaluations.updateEvaluation.mockResolvedValue({ affectedRows: 1 });
    const result = await editEvaluation(12, 9, change, officer);
    expect(evaluations.updateEvaluation).toHaveBeenCalledWith(9, 'needs_follow_up', 'Missing annex.', future, 'transaction');
    expect(result.oldValues).toEqual({ result: 'compliant', findings: 'Old text', follow_up_due: null });
    expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({ userId: 42, title: 'Research monitoring evaluation corrected' }));
  });

  it.each([
    ['another officer', saved({ evaluator_id: 99 }), 403],
    ['an answered follow-up', saved({ responded_at: '2026-12-01' }), 409],
    ['a resolved follow-up', saved({ resolved_at: '2026-12-01' }), 409],
    ['an evaluation older than the window', saved({ evaluated_at: '2000-01-01T00:00:00Z' }), 409],
  ])('refuses %s', async (_label, row, status) => {
    evaluations.findForUpdate.mockResolvedValue(row);
    await expect(editEvaluation(12, 9, change, officer)).rejects.toMatchObject({ status });
    expect(evaluations.updateEvaluation).not.toHaveBeenCalled();
  });

  it('applies the same field rules as recording one', async () => {
    await expect(editEvaluation(12, 9, { ...change, follow_up_due: '' }, officer)).rejects.toThrow(/due date/);
    expect(evaluations.findForUpdate).not.toHaveBeenCalled();
  });

  it('reports can_edit only inside the window', () => {
    const now = new Date('2026-12-12T12:00:00Z');
    expect(canEditEvaluation(saved({ evaluated_at: '2026-12-12T00:00:01Z' }), officer, now)).toBe(true);
    expect(canEditEvaluation(saved({ evaluated_at: '2026-12-11T11:59:59Z' }), officer, now)).toBe(false);
  });
});
