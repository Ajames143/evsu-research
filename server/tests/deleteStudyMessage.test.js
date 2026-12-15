jest.mock('../services/proposalService', () => ({ remove: jest.fn() }));
const ProposalService = require('../services/proposalService');
const ProposalController = require('../controllers/proposalController');

/** Calls the delete handler and returns the JSON it sends. */
async function deleteAndRead(result) {
  ProposalService.remove.mockResolvedValue(result);
  const res = { locals: {}, json: jest.fn(), status: jest.fn().mockReturnThis() };
  await ProposalController.remove({ params: { id: '5' }, query: {}, user: { id: 1, role: 'admin' } }, res, jest.fn());
  return res.json.mock.calls[0][0];
}

describe('delete messages', () => {
  it('names the whole study when the linked record went too', async () => {
    expect((await deleteAndRead({ alsoDeletedIds: [42], submissionType: 'complete_paper' })).message)
      .toBe('Study deleted: the proposal and its complete paper were removed.');
    expect((await deleteAndRead({ alsoDeletedIds: [90, 91], submissionType: 'proposal' })).message)
      .toBe('Study deleted: the proposal and its complete papers were removed.');
  });

  it('names the single record otherwise', async () => {
    expect((await deleteAndRead({ alsoDeletedIds: [], submissionType: 'complete_paper' })).message).toBe('Complete paper deleted.');
    expect((await deleteAndRead({ alsoDeletedIds: [], submissionType: 'proposal' })).message).toBe('Proposal deleted.');
  });
});
