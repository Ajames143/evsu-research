jest.mock('../repositories/progressRepository', () => ({
  count: jest.fn(),
  findPage: jest.fn(),
  insert: jest.fn(),
  raiseProposalProgress: jest.fn(),
}));

jest.mock('../repositories/proposalRepository', () => ({
  findDetail: jest.fn(),
  findAuthorship: jest.fn(),
  findProgressStateForUpdate: jest.fn(),
  applyStageChange: jest.fn(),
}));

jest.mock('../services/notificationService', () => ({
  notifyAdminProgressUpdate: jest.fn().mockResolvedValue(undefined),
  emitToMonitors: jest.fn(),
}));

jest.mock('../data/transaction', () => ({
  withTransaction: jest.fn(async callback => callback('test-connection')),
}));

const progressRepository = require('../repositories/progressRepository');
const proposalRepository = require('../repositories/proposalRepository');
const NotificationService = require('../services/notificationService');
const ProgressService = require('../services/progressService');

const coAuthor = {
  id: 82,
  role: 'faculty',
  instructor_id: 18,
  email: 'coauthor@evsu.edu.ph',
  first_name: 'Carla',
  last_name: 'Coauthor',
};

const activeProposal = {
  id: 41,
  instructor_id: 7,
  title: 'A Shared Research Study',
  status: 'ongoing',
  stage: 'ongoing',
  submission_type: 'proposal',
  progress_percent: 35,
};

describe('ProgressService co-author access', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    proposalRepository.findDetail.mockResolvedValue(activeProposal);
    proposalRepository.findAuthorship.mockResolvedValue({ id: 501 });
    proposalRepository.findProgressStateForUpdate.mockResolvedValue(activeProposal);
    progressRepository.insert.mockResolvedValue({ insertId: 1 });
    progressRepository.raiseProposalProgress.mockResolvedValue(undefined);
  });

  test('a tagged faculty co-author can update the shared proposal', async () => {
    await ProgressService.add({
      proposal_id: activeProposal.id,
      milestone: 'Completed data gathering',
      percentage: 60,
      remarks: 'All target respondents completed the survey.',
    }, coAuthor);

    expect(proposalRepository.findAuthorship).toHaveBeenCalledWith(
      activeProposal.id,
      coAuthor.instructor_id,
      coAuthor.email
    );
    expect(progressRepository.insert).toHaveBeenCalledWith({
      proposalId: activeProposal.id,
      milestone: 'Completed data gathering',
      percentage: 60,
      remarks: 'All target respondents completed the survey.',
    }, 'test-connection');
    expect(progressRepository.raiseProposalProgress).toHaveBeenCalledWith(
      activeProposal.id,
      60,
      'test-connection'
    );
    expect(NotificationService.notifyAdminProgressUpdate).toHaveBeenCalledWith(
      activeProposal.id,
      expect.objectContaining({ authorUserId: coAuthor.id, percentage: 60 })
    );
  });

  test('an untagged faculty member cannot update another proposal', async () => {
    proposalRepository.findAuthorship.mockResolvedValue(undefined);

    await expect(ProgressService.add({
      proposal_id: activeProposal.id,
      milestone: 'Attempted update',
      percentage: 70,
    }, coAuthor)).rejects.toMatchObject({ status: 403 });

    expect(progressRepository.insert).not.toHaveBeenCalled();
    expect(progressRepository.raiseProposalProgress).not.toHaveBeenCalled();
  });

  test('progress cannot be logged until the proposal is ongoing', async () => {
    proposalRepository.findProgressStateForUpdate.mockResolvedValue({
      ...activeProposal,
      stage: 'approved',
      status: 'approved',
    });

    await expect(ProgressService.add({
      proposal_id: activeProposal.id,
      milestone: 'Premature implementation update',
      percentage: 40,
    }, coAuthor)).rejects.toMatchObject({ status: 409 });

    expect(progressRepository.insert).not.toHaveBeenCalled();
  });

  test('a newer progress update cannot move the study backward', async () => {
    proposalRepository.findProgressStateForUpdate.mockResolvedValue({
      ...activeProposal,
      progress_percent: 65,
    });

    await expect(ProgressService.add({
      proposal_id: activeProposal.id,
      milestone: 'Older milestone reported late',
      percentage: 50,
    }, coAuthor)).rejects.toMatchObject({
      status: 409,
      message: 'Progress cannot decrease from 65% to 50%.',
    });

    expect(progressRepository.insert).not.toHaveBeenCalled();
  });

  test.each([-1, 101, 42.5, 'not-a-number', '   ', null, false, true, [], [25]])(
    'rejects an invalid percentage: %s',
    async percentage => {
      await expect(ProgressService.add({
        proposal_id: activeProposal.id,
        milestone: 'Invalid percentage',
        percentage,
      }, coAuthor)).rejects.toMatchObject({ status: 400 });

      expect(proposalRepository.findDetail).not.toHaveBeenCalled();
      expect(progressRepository.insert).not.toHaveBeenCalled();
    }
  );

  test.each([0, '0'])('records an explicit zero (%p) for an ongoing proposal', async percentage => {
    proposalRepository.findProgressStateForUpdate.mockResolvedValue({
      ...activeProposal, progress_percent: 0,
    });
    await ProgressService.add({
      proposal_id: activeProposal.id, milestone: 'Baseline recorded', percentage,
    }, coAuthor);
    expect(progressRepository.insert).toHaveBeenCalledWith(
      expect.objectContaining({ percentage: 0 }), 'test-connection',
    );
  });

  test('100 percent records the milestone and completes ongoing research atomically', async () => {
    await ProgressService.add({
      proposal_id: activeProposal.id,
      milestone: 'All deliverables completed',
      percentage: 100,
    }, coAuthor);

    expect(proposalRepository.applyStageChange).toHaveBeenCalledWith(
      activeProposal.id,
      expect.objectContaining({ status: 'completed', stage: 'completed' }),
      'test-connection'
    );
    expect(NotificationService.emitToMonitors).toHaveBeenCalledWith('proposal_updated', {
      id: activeProposal.id,
      status: 'completed',
      stage: 'completed',
    });
  });

  test('the faculty progress list includes proposals linked through authorship', async () => {
    progressRepository.count.mockResolvedValue(0);
    progressRepository.findPage.mockResolvedValue([]);

    await ProgressService.list(coAuthor, {});

    const [where, params] = progressRepository.count.mock.calls[0];
    expect(where).toContain('rp.deleted_at IS NULL');
    expect(progressRepository.findPage).toHaveBeenCalledWith(where, params, expect.any(Object));
    expect(where).toContain('submission_authors');
    expect(where).toContain('sa.instructor_id = ?');
    expect(params).toEqual([coAuthor.instructor_id, coAuthor.instructor_id]);
  });
});
