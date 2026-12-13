jest.mock('../repositories/proposalRepository', () => ({ findEditable: jest.fn(), findOwned: jest.fn(), findAuthorship: jest.fn() }));
jest.mock('../services/orgScopeService', () => ({ assertCovers: jest.fn() }));

const proposals = require('../repositories/proposalRepository');
const scope = require('../services/orgScopeService');
const { ForbiddenError } = require('../core/AppError');
const { assertMayReadProposal, assertOwnsProposal } = require('../services/proposalAccess');

const coordinator = { role: 'coordinator', scope_campus: 'Main' };
const message = 'This output and proposal must have the same owner.';

beforeEach(() => {
  jest.resetAllMocks();
  proposals.findEditable.mockResolvedValue({ id: 8, instructor_id: 4 });
});

it('checks the linked proposal campus when its owner matches the output owner', async () => {
  await expect(assertOwnsProposal(coordinator, 8, message, 4)).resolves.toBeUndefined();
  expect(scope.assertCovers).toHaveBeenCalledWith(coordinator, 4);
});

it('rejects a proposal whose owner differs from the output owner', async () => {
  await expect(assertOwnsProposal(coordinator, 8, message, 5)).rejects.toBeInstanceOf(ForbiddenError);
});

it('preserves the organizational restriction for an otherwise valid link', async () => {
  scope.assertCovers.mockRejectedValue(new ForbiddenError('Outside your scope.'));
  await expect(assertOwnsProposal(coordinator, 8, message, 4)).rejects.toThrow('Outside your scope.');
});

it('checks faculty authorship before granting access to another proposal', async () => {
  const faculty = { role: 'faculty', instructor_id: 7, email: 'researcher@example.com' };
  const proposal = { id: 8, instructor_id: 4 };
  await expect(assertMayReadProposal(faculty, proposal)).rejects.toBeInstanceOf(ForbiddenError);
  expect(proposals.findAuthorship).toHaveBeenCalledWith(8, 7, faculty.email);
  proposals.findAuthorship.mockResolvedValue({ id: 5 });
  await expect(assertMayReadProposal(faculty, proposal)).resolves.toBeUndefined();
});

it('propagates the organization restriction when reading the proposal', async () => {
  scope.assertCovers.mockRejectedValue(new ForbiddenError('Outside your scope.'));
  await expect(assertMayReadProposal(coordinator, { id: 8, instructor_id: 4 })).rejects.toThrow('Outside your scope.');
});
