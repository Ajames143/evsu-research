jest.mock('../repositories/authorRepository', () => ({
  findProposalOwner: jest.fn(),
  findByProposal: jest.fn(),
  findForUpdate: jest.fn(),
  findAuthor: jest.fn(),
}));
jest.mock('../repositories/proposalRepository', () => ({ findAuthorship: jest.fn() }));
jest.mock('../repositories/reviewRepository', () => ({ findActiveAssignment: jest.fn() }));
jest.mock('../services/orgScopeService', () => ({ assertCovers: jest.fn() }));
jest.mock('../data/transaction', () => ({ withTransaction: (work) => work({}) }));

const authors = require('../repositories/authorRepository');
const reviews = require('../repositories/reviewRepository');
const scope = require('../services/orgScopeService');
const service = require('../services/authorService');
const { ForbiddenError } = require('../core/AppError');

const coordinator = { id: 3, role: 'coordinator', scope_campus: 'Main' };
const owner = { id: 4, role: 'faculty', instructor_id: 6 };

beforeEach(() => {
  jest.clearAllMocks();
  reviews.findActiveAssignment.mockResolvedValue(null);
  authors.findProposalOwner.mockResolvedValue({ id: 1, instructor_id: owner.instructor_id, user_id: owner.id });
  authors.findByProposal.mockResolvedValue([{ id: 2 }]);
  authors.findForUpdate.mockResolvedValue({ proposal_id: 1 });
  authors.findAuthor.mockResolvedValue({ proposal_id: 1, author_role: 'co' });
  scope.assertCovers.mockRejectedValue(new ForbiddenError('Outside your scope.'));
});

it('returns the roster to the proposal owner', async () => {
  await expect(service.listForProposal(1, owner)).resolves.toEqual([{ id: 2 }]);
});

it('checks organization scope before loading the roster', async () => {
  await expect(service.listForProposal(1, coordinator)).rejects.toBeInstanceOf(ForbiddenError);
  expect(scope.assertCovers).toHaveBeenCalledWith(coordinator, owner.instructor_id);
  expect(authors.findByProposal).not.toHaveBeenCalled();
});

it('allows a coordinator assigned to the review panel to read the roster outside their scope', async () => {
  reviews.findActiveAssignment.mockResolvedValueOnce({ id: 9 });
  await expect(service.listForProposal(1, coordinator)).resolves.toEqual([{ id: 2 }]);
  expect(reviews.findActiveAssignment).toHaveBeenCalledWith(1, coordinator.id);
});

it.each([
  ['add', () => service.addCoAuthor(1, { name: 'Contributor' }, coordinator)],
  ['reorder', () => service.reorder(1, [2], coordinator)],
  ['promote', () => service.update(2, { author_role: 'lead' }, coordinator)],
  ['remove', () => service.remove(2, coordinator)],
])('checks organization scope before the %s action', async (_action, run) => {
  await expect(run()).rejects.toBeInstanceOf(ForbiddenError);
  expect(scope.assertCovers).toHaveBeenCalledWith(coordinator, owner.instructor_id);
});
