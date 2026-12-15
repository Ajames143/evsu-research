jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../repositories/proposalRepository', () => ({
  findDetail:        jest.fn(),
  findAuthorUserIds: jest.fn(),
}));
jest.mock('../services/orgScopeService', () => ({ assertCovers: jest.fn().mockResolvedValue(undefined) }));
jest.mock('../services/notificationService', () => ({ notifyAuthorsProgressUpdateRequest: jest.fn().mockResolvedValue(undefined) }));

const proposals = require('../repositories/proposalRepository');
const NotificationService = require('../services/notificationService');
const ProposalService = require('../services/proposalService');

const ADMIN = { id: 1, role: 'admin', first_name: 'Ana', last_name: 'Cruz' };
const proposal = (over = {}) => ({
  id: 42, title: 'Pedal Generator', submission_type: 'proposal', stage: 'ongoing', status: 'ongoing',
  progress_percent: 20, instructor_id: 7, ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  proposals.findAuthorUserIds.mockResolvedValue([{ user_id: 3, name: 'Aljon Abines' }]);
});

describe('ProposalService.requestUpdate', () => {
  it.each(['draft', 'submitted', 'research_hearing', 'revision', 'approved', 'ongoing'])(
    'asks the authors of a %s proposal for an update', async (stage) => {
      proposals.findDetail.mockResolvedValue(proposal({ stage, status: stage }));
      const res = await ProposalService.requestUpdate(42, { message: ' Please update. ' }, ADMIN);
      expect(NotificationService.notifyAuthorsProgressUpdateRequest).toHaveBeenCalledWith(42, expect.objectContaining({
        customMessage: 'Please update.', authorUserIds: [3], senderName: 'Ana Cruz',
      }));
      expect(res.recipients).toEqual(['Aljon Abines']);
    });

  it.each(['rejected', 'terminated'])('refuses a %s proposal', async (stage) => {
    proposals.findDetail.mockResolvedValue(proposal({ stage, status: stage }));
    await expect(ProposalService.requestUpdate(42, {}, ADMIN)).rejects.toMatchObject({ status: 400 });
    expect(NotificationService.notifyAuthorsProgressUpdateRequest).not.toHaveBeenCalled();
  });

  it('refuses finished research and complete papers', async () => {
    proposals.findDetail.mockResolvedValue(proposal({ stage: 'completed', status: 'completed' }));
    await expect(ProposalService.requestUpdate(42, {}, ADMIN)).rejects.toMatchObject({ status: 400 });
    proposals.findDetail.mockResolvedValue(proposal({ submission_type: 'complete_paper' }));
    await expect(ProposalService.requestUpdate(42, {}, ADMIN)).rejects.toMatchObject({ status: 400 });
  });

  it('says so when no author has an account to notify', async () => {
    proposals.findDetail.mockResolvedValue(proposal());
    proposals.findAuthorUserIds.mockResolvedValue([]);
    await expect(ProposalService.requestUpdate(42, {}, ADMIN)).rejects.toMatchObject({ status: 400 });
  });
});
