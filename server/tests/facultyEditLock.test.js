jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../repositories/proposalRepository', () => ({
  findEditable:    jest.fn(),
  findAuthorship:  jest.fn(),
}));
jest.mock('../services/orgScopeService', () => ({ assertCovers: jest.fn().mockResolvedValue(undefined) }));

const proposals = require('../repositories/proposalRepository');
const ProposalService = require('../services/proposalService');
const { FACULTY_LOCKED_STAGES } = require('../domain/proposal');

const FACULTY = { id: 52, role: 'faculty', instructor_id: 60, email: 'lead@evsu.edu.ph' };
const ADMIN = { id: 1, role: 'admin' };
const record = (stage) => ({ id: 42, instructor_id: 60, stage, status: stage, submission_type: 'proposal', progress_percent: 0 });

// An empty title is refused right after the lock check, so a 400 here means
// the call got past the lock and a 409 means the lock stopped it.
const body = { title: '' };

beforeEach(() => jest.clearAllMocks());

describe('ProposalService.update — faculty edit lock', () => {
  it.each(['submitted', 'research_hearing', 'in_house_review', 'review_completed', 'deferred'])(
    'refuses faculty edits while the research is %s', async (stage) => {
      proposals.findEditable.mockResolvedValue(record(stage));
      await expect(ProposalService.update(42, body, FACULTY)).rejects.toMatchObject({
        status: 409, message: expect.stringMatching(/with ORME for review/),
      });
    });

  it.each(['rejected', 'terminated'])('refuses faculty edits to %s research as closed', async (stage) => {
    proposals.findEditable.mockResolvedValue(record(stage));
    await expect(ProposalService.update(42, body, FACULTY)).rejects.toMatchObject({
      status: 409, message: expect.stringMatching(/closed/),
    });
  });

  it.each(['draft', 'revision', 'approved', 'ongoing', 'completed'])(
    'lets faculty edit %s research', async (stage) => {
      proposals.findEditable.mockResolvedValue(record(stage));
      await expect(ProposalService.update(42, body, FACULTY)).rejects.toMatchObject({ status: 400 });
    });

  it('does not lock admins and coordinators', async () => {
    for (const stage of FACULTY_LOCKED_STAGES) {
      proposals.findEditable.mockResolvedValue(record(stage));
      await expect(ProposalService.update(42, body, ADMIN)).rejects.toMatchObject({ status: 400 });
    }
  });
});
