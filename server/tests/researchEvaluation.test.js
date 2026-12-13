jest.mock('../repositories/verificationRepository', () => ({}));
jest.mock('../repositories/categoryRepository', () => ({}));
jest.mock('../repositories/proposalRepository', () => ({
  findProgressStateForUpdate: jest.fn(),
  findDetail: jest.fn(),
  findAuthorship: jest.fn(),
}));
jest.mock('../repositories/researchEvaluationRepository', () => ({ addEvaluation: jest.fn() }));
jest.mock('../data/transaction', () => ({ withTransaction: fn => fn('transaction') }));
jest.mock('../services/notificationService', () => ({ notify: jest.fn() }));

const proposals = require('../repositories/proposalRepository');
const evaluations = require('../repositories/researchEvaluationRepository');
const notifications = require('../services/notificationService');
const { evaluate } = require('../services/researchEvaluationService');

describe('officer project evaluation', () => {
  const user = { id: 85, role: 'monitoring_viewer', email: 'officer@example.com' };
  const request = { result: 'needs_follow_up', findings: '  Attach the updated report.  ' };

  beforeEach(() => {
    jest.resetAllMocks();
    proposals.findProgressStateForUpdate.mockResolvedValue({ id: 12 });
    proposals.findDetail.mockResolvedValue({ author_user_id: 42, title: 'Research Project' });
    proposals.findAuthorship.mockResolvedValue(null);
    evaluations.addEvaluation.mockResolvedValue(3);
  });

  it('records the finding and notifies the faculty member', async () => {
    await expect(evaluate(12, request, user)).resolves.toEqual({
      id: 3, result: 'needs_follow_up', findings: 'Attach the updated report.',
    });
    expect(evaluations.addEvaluation).toHaveBeenCalledWith(
      12, 85, 'needs_follow_up', 'Attach the updated report.', 'transaction',
    );
    expect(notifications.notify).toHaveBeenCalledWith(expect.objectContaining({
      userId: 42, link: '/research/12', message: expect.stringContaining('Attach the updated report.'),
    }));
  });

  it('rejects an officer who is also an author', async () => {
    proposals.findAuthorship.mockResolvedValue({ id: 4 });
    await expect(evaluate(12, request, user)).rejects.toThrow('You cannot evaluate research you authored.');
    expect(evaluations.addEvaluation).not.toHaveBeenCalled();
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it('rejects unrecognized findings and blank remarks before writing', async () => {
    await expect(evaluate(12, { ...request, result: 'approved' }, user)).rejects.toThrow('Choose a compliance finding.');
    await expect(evaluate(12, { ...request, findings: '   ' }, user)).rejects.toThrow('Enter findings');
    expect(evaluations.addEvaluation).not.toHaveBeenCalled();
  });
});
