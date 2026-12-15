jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../repositories/reviewRepository', () => ({
  countMyAssignments: jest.fn(),
  findMyAssignments: jest.fn(),
}));

const reviews = require('../repositories/reviewRepository');
const ReviewService = require('../services/reviewService');

const JAMES = { id: 43, role: 'coordinator' };
const seat = (over) => ({
  id: 8, proposal_id: 42, stage: 'research_hearing', status: 'pending',
  days_past_due: 3, total_score: null, ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  reviews.countMyAssignments.mockResolvedValue(1);
});

describe('a panel seat once ORME has decided the submission', () => {
  it('reads Concluded, not pending or overdue, when the proposal has moved on', async () => {
    reviews.findMyAssignments.mockResolvedValue([seat({ proposal_stage: 'ongoing' })]);
    const { data: [row] } = await ReviewService.myAssignments(JAMES, {});
    expect(row).toMatchObject({ status: 'concluded', overdue: false });
  });

  it('stays pending while the hearing is on or its outcome is awaited', async () => {
    for (const proposalStage of ['research_hearing', 'review_completed']) {
      reviews.findMyAssignments.mockResolvedValue([seat({ proposal_stage: proposalStage })]);
      const { data: [row] } = await ReviewService.myAssignments(JAMES, {});
      expect(row).toMatchObject({ status: 'pending', overdue: true });
    }
  });

  it('leaves decided seats out of the pending count the sidebar badge reads', async () => {
    reviews.findMyAssignments.mockResolvedValue([]);
    await ReviewService.myAssignments(JAMES, { status: 'pending' });
    const [conds] = reviews.countMyAssignments.mock.calls[0];
    expect(conds).toContain("rp.stage IN (a.stage, 'review_completed')");
  });
});
