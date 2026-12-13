jest.mock('../repositories/techTransferRepository', () => ({ findLiveForWrite: jest.fn(), patch: jest.fn() }));
jest.mock('../repositories/commercializationRepository', () => ({ findLiveForWrite: jest.fn(), patch: jest.fn() }));
jest.mock('../repositories/proposalRepository', () => ({ findOwned: jest.fn() }));
jest.mock('../services/orgScopeService', () => ({ assertCovers: jest.fn() }));
jest.mock('../services/verificationService', () => ({ afterEdit: jest.fn() }));

const techTransfers = require('../repositories/techTransferRepository');
const commercialization = require('../repositories/commercializationRepository');
const proposals = require('../repositories/proposalRepository');
const TechTransferService = require('../services/techTransferService');
const CommercializationService = require('../services/commercializationService');

const faculty = { id: 2, role: 'faculty', instructor_id: 7 };

describe.each([
  ['technology transfer', TechTransferService, techTransfers, { title: 'Updated title' }],
  ['commercialization', CommercializationService, commercialization, { product_name: 'Updated name' }],
])('%s proposal link when saving a research update', (_name, service, repository, details) => {
  beforeEach(() => {
    jest.clearAllMocks();
    repository.findLiveForWrite.mockResolvedValue({ instructor_id: 7, proposal_id: 19 });
    proposals.findOwned.mockResolvedValue(undefined);
  });

  it('can clear the optional proposal link using the None option', async () => {
    await service.update(1, { ...details, proposal_id: '' }, faculty);

    expect(proposals.findOwned).not.toHaveBeenCalled();
    expect(repository.patch).toHaveBeenCalledWith(1, expect.objectContaining({
      params: [...Object.values(details), null],
    }));
  });

  it('can edit details with an unchanged existing link', async () => {
    await service.update(1, { ...details, proposal_id: '19' }, faculty);

    expect(proposals.findOwned).not.toHaveBeenCalled();
    expect(repository.patch).toHaveBeenCalledTimes(1);
  });

  it('rejects a new link to a proposal owned by someone else', async () => {
    await expect(service.update(1, { ...details, proposal_id: '20' }, faculty)).rejects.toMatchObject({ status: 403 });

    expect(proposals.findOwned).toHaveBeenCalledWith(20, faculty.instructor_id);
    expect(repository.patch).not.toHaveBeenCalled();
  });
});
