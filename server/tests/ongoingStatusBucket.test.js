jest.mock('../repositories/proposalRepository', () => ({
  countDocuments: jest.fn().mockResolvedValue(0),
  findDocumentPage: jest.fn().mockResolvedValue([]),
  departmentNames: jest.fn().mockResolvedValue([]),
  collegeNames: jest.fn().mockResolvedValue([]),
  findDostEntriesForProposals: jest.fn().mockResolvedValue([]),
}));
const proposals = require('../repositories/proposalRepository');
const ProposalService = require('../services/proposalService');

async function whereFor(query) {
  proposals.countDocuments.mockClear();
  await ProposalService.listDocuments({ role: 'admin' }, { type: 'proposal', ...query });
  return proposals.countDocuments.mock.calls[0][0];
}

describe('Ongoing means marked Ongoing', () => {
  it('keeps an approved proposal out of the Ongoing status group', async () => {
    const where = await whereFor({ status: 'ongoing' });
    expect(where).toMatch(/IN \('ongoing', 'suspended'\)/);
    expect(where).not.toMatch(/'approved'/);
  });

  it('gives approved proposals their own status group', async () => {
    expect(await whereFor({ status: 'approved' })).toMatch(/= 'approved'/);
  });

  it('keeps an approved proposal off the Ongoing track', async () => {
    const where = await whereFor({ track: 'ongoing' });
    expect(where).toContain('rp.stage = "ongoing"');
    expect(where).not.toMatch(/"approved"/);
  });
});
