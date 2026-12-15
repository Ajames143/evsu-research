jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../repositories/proposalRepository', () => ({ findAuthorship: jest.fn() }));
jest.mock('../repositories/reviewRepository', () => ({ findActiveAssignment: jest.fn() }));
jest.mock('../services/orgScopeService', () => ({ assertCovers: jest.fn() }));

const proposals = require('../repositories/proposalRepository');
const reviews = require('../repositories/reviewRepository');
const OrgScopeService = require('../services/orgScopeService');
const { ForbiddenError } = require('../core/AppError');
const { assertMayReadProposal } = require('../services/proposalAccess');

const proposal = { id: 42, instructor_id: 60 };
const MENTOR = { id: 70, role: 'faculty', instructor_id: 71, email: 'mentor@evsu.edu.ph' };
const COORDINATOR = { id: 43, role: 'coordinator' };

beforeEach(() => {
  jest.clearAllMocks();
  proposals.findAuthorship.mockResolvedValue(null);
  reviews.findActiveAssignment.mockResolvedValue(null);
  OrgScopeService.assertCovers.mockResolvedValue(undefined);
});

describe('assertMayReadProposal — panel members', () => {
  it('lets a faculty panel member read research that is not theirs', async () => {
    reviews.findActiveAssignment.mockResolvedValue({ id: 8 });
    await expect(assertMayReadProposal(MENTOR, proposal)).resolves.toBeUndefined();
    expect(reviews.findActiveAssignment).toHaveBeenCalledWith(42, 70);
  });

  it('still refuses other faculty', async () => {
    await expect(assertMayReadProposal(MENTOR, proposal)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it('lets a coordinator on the panel read research outside their scope', async () => {
    OrgScopeService.assertCovers.mockRejectedValue(new ForbiddenError('Outside your scope.'));
    reviews.findActiveAssignment.mockResolvedValue({ id: 8 });
    await expect(assertMayReadProposal(COORDINATOR, proposal)).resolves.toBeUndefined();
  });

  it('keeps refusing an out-of-scope coordinator who is not on the panel', async () => {
    OrgScopeService.assertCovers.mockRejectedValue(new ForbiddenError('Outside your scope.'));
    await expect(assertMayReadProposal(COORDINATOR, proposal)).rejects.toThrow('Outside your scope.');
  });

  it('does not look up assignments when the role already grants access', async () => {
    await assertMayReadProposal(COORDINATOR, proposal);
    expect(reviews.findActiveAssignment).not.toHaveBeenCalled();
  });
});
