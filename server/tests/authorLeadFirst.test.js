jest.mock('../repositories/authorRepository', () => ({
  findProposalOwner: jest.fn(),
  findForUpdate: jest.fn(),
  demoteOtherLeads: jest.fn(),
  patch: jest.fn(),
  setSortOrder: jest.fn(),
  findOrderForUpdate: jest.fn(),
}));
jest.mock('../repositories/proposalRepository', () => ({ findAuthorship: jest.fn() }));
jest.mock('../services/orgScopeService', () => ({ assertCovers: jest.fn() }));
jest.mock('../data/transaction', () => ({ withTransaction: (work) => work({}) }));

const authors = require('../repositories/authorRepository');
const service = require('../services/authorService');

const owner = { id: 4, role: 'faculty', instructor_id: 6 };

/** The final position each author id was given, after every renumber. */
const finalOrder = () => {
  const position = new Map();
  for (const [id, , sortOrder] of authors.setSortOrder.mock.calls) position.set(id, sortOrder);
  return [...position.entries()].sort((a, b) => a[1] - b[1]).map(([id]) => id);
};

beforeEach(() => {
  jest.clearAllMocks();
  authors.findProposalOwner.mockResolvedValue({ id: 1, instructor_id: owner.instructor_id, user_id: owner.id });
  authors.findForUpdate.mockResolvedValue({ proposal_id: 1 });
});

describe('the lead author is always author 1', () => {
  it('keeps the lead first when a reorder moves a co-author above it', async () => {
    // Order sent: co-author 11 above lead 10. The roster as stored after it:
    authors.findOrderForUpdate.mockResolvedValue([
      { id: 11, author_role: 'co' }, { id: 10, author_role: 'lead' }, { id: 12, author_role: 'co' },
    ]);
    await service.reorder(1, [11, 10, 12], owner);
    expect(finalOrder()).toEqual([10, 11, 12]);
  });

  it('moves a newly promoted lead to the front, keeping the others in order', async () => {
    authors.findOrderForUpdate.mockResolvedValue([
      { id: 10, author_role: 'co' }, { id: 11, author_role: 'co' }, { id: 12, author_role: 'lead' },
    ]);
    await service.update(12, { author_role: 'lead' }, owner);
    expect(authors.demoteOtherLeads).toHaveBeenCalledWith(1, 12, {});
    expect(finalOrder()).toEqual([12, 10, 11]);
  });
});
