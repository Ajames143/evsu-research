jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../repositories/proposalRepository', () => ({
  findLive: jest.fn(),
  findLinkedPaper: jest.fn(),
  create: jest.fn(),
  setParentProposal: jest.fn(),
  findAuthors: jest.fn(),
  insertAuthor: jest.fn(),
  findAuthorUserIds: jest.fn(),
  softDelete: jest.fn(),
  softDeleteOutputs: jest.fn(),
  findLinkedPaperIds: jest.fn(),
}));
jest.mock('../services/orgScopeService', () => ({ assertCovers: jest.fn() }));
jest.mock('../data/transaction', () => ({ withTransaction: (fn) => fn('conn') }));
jest.mock('../services/notificationService', () => ({ notifyBulk: jest.fn(), emitToMonitors: jest.fn() }));
jest.mock('../utils/logger', () => ({ logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() } }));

const proposals = require('../repositories/proposalRepository');
const NotificationService = require('../services/notificationService');
const ProposalService = require('../services/proposalService');

const OWNER = { id: 5, role: 'faculty', instructor_id: 50 };
const PROPOSAL = {
  id: 42, instructor_id: 50, submission_type: 'proposal', stage: 'ongoing',
  title: 'Water quality study', cycle_year: 2025, quarter: 2,
  start_date: '2025-04-01', end_date: '2025-12-31',
};

beforeEach(() => {
  jest.clearAllMocks();
  proposals.findLive.mockResolvedValue(PROPOSAL);
  proposals.findLinkedPaper.mockResolvedValue(null);
  proposals.create.mockResolvedValue(90);
  proposals.findAuthors.mockResolvedValue([
    { instructor_id: 50, name: 'Lead Author', email: 'lead@evsu.edu.ph', author_role: 'lead', affiliation: null, is_external: 0 },
    { instructor_id: null, name: 'Guest Author', email: null, author_role: 'co', affiliation: 'UP', is_external: 1 },
  ]);
  proposals.findAuthorUserIds.mockResolvedValue([{ user_id: 5 }, { user_id: 7 }]);
});

describe('ProposalService.startCompletePaper', () => {
  it('creates a linked complete-paper draft carrying the proposal details and authors', async () => {
    const result = await ProposalService.startCompletePaper(42, OWNER);

    expect(result).toMatchObject({ id: 90, existing: false });
    expect(proposals.create).toHaveBeenCalledWith(expect.objectContaining({
      instructorId: 50, submissionType: 'complete_paper', title: 'Water quality study',
      cycleYear: 2025, quarter: 2, startDate: '2025-04-01', endDate: '2025-12-31',
    }), 'conn');
    expect(proposals.setParentProposal).toHaveBeenCalledWith(90, 42, 'conn');
    expect(proposals.insertAuthor).toHaveBeenNthCalledWith(1, 90,
      expect.objectContaining({ name: 'Lead Author', author_role: 'lead', sort_order: 0 }), 'conn');
    expect(proposals.insertAuthor).toHaveBeenNthCalledWith(2, 90,
      expect.objectContaining({ name: 'Guest Author', author_role: 'co', sort_order: 1, is_external: 1 }), 'conn');
    // The co-author is told; the owner who started it is not.
    expect(NotificationService.notifyBulk).toHaveBeenCalledWith([7], expect.any(Object));
  });

  it('opens the existing paper instead of making a second one', async () => {
    proposals.findLinkedPaper.mockResolvedValue({ id: 77 });
    const result = await ProposalService.startCompletePaper(42, OWNER);
    expect(result).toMatchObject({ id: 77, existing: true });
    expect(proposals.create).not.toHaveBeenCalled();
  });

  it('refuses anyone but the owner', async () => {
    await expect(ProposalService.startCompletePaper(42, { id: 9, role: 'faculty', instructor_id: 51 }))
      .rejects.toMatchObject({ status: 403 });
    await expect(ProposalService.startCompletePaper(42, { id: 1, role: 'admin' }))
      .rejects.toMatchObject({ status: 403 });
  });

  it.each(['draft', 'submitted', 'research_hearing', 'revision', 'rejected'])(
    'refuses a proposal that is %s', async (stage) => {
      proposals.findLive.mockResolvedValue({ ...PROPOSAL, stage });
      await expect(ProposalService.startCompletePaper(42, OWNER)).rejects.toMatchObject({ status: 409 });
    });

  it('refuses a record that is already a complete paper', async () => {
    proposals.findLive.mockResolvedValue({ ...PROPOSAL, submission_type: 'complete_paper', stage: 'completed' });
    await expect(ProposalService.startCompletePaper(42, OWNER)).rejects.toMatchObject({ status: 400 });
  });

  it('returns 404 for a missing proposal', async () => {
    proposals.findLive.mockResolvedValue(null);
    await expect(ProposalService.startCompletePaper(42, OWNER)).rejects.toMatchObject({ status: 404 });
  });
});

describe('ProposalService.remove deletes the whole study', () => {
  const ADMIN = { id: 1, role: 'admin' };
  const PROPOSAL_ROW = { id: 42, instructor_id: 50, submission_type: 'proposal', stage: 'ongoing', status: 'ongoing', parent_proposal_id: null };
  const paper = (stage) => ({ id: 90, instructor_id: 50, submission_type: 'complete_paper', stage, status: stage, parent_proposal_id: 42 });

  it('takes the proposal with an accepted paper', async () => {
    proposals.findLive.mockImplementation(async (id) => (id === 90 ? paper('completed') : PROPOSAL_ROW));
    expect(await ProposalService.remove(90, ADMIN)).toMatchObject({ alsoDeletedIds: [42] });
    expect(proposals.softDelete).toHaveBeenCalledWith(90, 'conn');
    expect(proposals.softDelete).toHaveBeenCalledWith(42, 'conn');
    // Each record's research outputs go with it.
    expect(proposals.softDeleteOutputs).toHaveBeenCalledWith(90, 'conn');
    expect(proposals.softDeleteOutputs).toHaveBeenCalledWith(42, 'conn');
  });

  it('deletes a paper not yet accepted on its own, keeping the ongoing project', async () => {
    proposals.findLive.mockResolvedValue(paper('draft'));
    expect(await ProposalService.remove(90, ADMIN)).toMatchObject({ alsoDeletedIds: [] });
    expect(proposals.softDelete).toHaveBeenCalledTimes(1);
  });

  it('takes the papers started from a deleted proposal', async () => {
    proposals.findLive.mockResolvedValue(PROPOSAL_ROW);
    proposals.findLinkedPaperIds.mockResolvedValue([{ id: 90, instructor_id: 50 }]);
    expect(await ProposalService.remove(42, ADMIN)).toMatchObject({ alsoDeletedIds: [90] });
    expect(proposals.softDelete).toHaveBeenCalledWith(42, 'conn');
    expect(proposals.softDelete).toHaveBeenCalledWith(90, 'conn');
  });

  it('deletes a proposal with no papers alone', async () => {
    proposals.findLive.mockResolvedValue(PROPOSAL_ROW);
    proposals.findLinkedPaperIds.mockResolvedValue([]);
    expect(await ProposalService.remove(42, ADMIN)).toMatchObject({ alsoDeletedIds: [] });
    expect(proposals.softDelete).toHaveBeenCalledTimes(1);
  });
});
