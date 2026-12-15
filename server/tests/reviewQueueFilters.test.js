jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../repositories/reviewRepository', () => ({
  countQueue:  jest.fn().mockResolvedValue(0),
  findQueue:   jest.fn().mockResolvedValue([]),
  queueCounts: jest.fn().mockResolvedValue({}),
}));
jest.mock('../utils/reviewPanel', () => ({
  ...jest.requireActual('../utils/reviewPanel'),
  reviewSettings: jest.fn().mockResolvedValue({ minReviewers: 0 }),
}));

const reviews = require('../repositories/reviewRepository');
const ReviewService = require('../services/reviewService');

const ADMIN = { id: 1, role: 'admin' };
const whereFor = async (filter) => {
  reviews.findQueue.mockClear();
  await ReviewService.queue({ filter }, ADMIN);
  return reviews.findQueue.mock.calls[0][0];
};

describe('review queue filters, named as the stage stepper names the steps', () => {
  it('Proposal Hearing keeps only proposals under review', async () => {
    const where = await whereFor('hearing');
    expect(where).toContain("rp.stage IN ('research_hearing', 'in_house_review', 'review_completed', 'deferred')");
    expect(where).toContain("COALESCE(rp.submission_type, 'proposal') = 'proposal'");
    expect(where).not.toContain("NOT COALESCE(rp.submission_type, 'proposal') = 'proposal' AND NOT");
  });

  it('In-House Review keeps only complete papers under review', async () => {
    const where = await whereFor('in_house');
    expect(where).toContain("NOT COALESCE(rp.submission_type, 'proposal') = 'proposal'");
  });

  it('still answers the older under_review filter other screens use', async () => {
    expect(await whereFor('under_review')).toContain("rp.stage IN ('research_hearing', 'in_house_review', 'review_completed', 'deferred')");
  });

  it('never queues an accepted paper: no filter reaches the completed stage', async () => {
    for (const filter of ['all', 'submitted', 'hearing', 'in_house', 'saved']) {
      expect(await whereFor(filter)).not.toMatch(/'completed'/);
    }
  });

  it('lists saved complete papers under All Pending and Saved Papers', async () => {
    const saved = "(rp.stage = 'draft' AND rp.submission_type = 'complete_paper')";
    expect(await whereFor('saved')).toBe(saved);
    expect(await whereFor('all')).toContain(saved);
    for (const filter of ['submitted', 'hearing', 'in_house']) {
      expect(await whereFor(filter)).not.toContain("rp.stage = 'draft'");
    }
  });
});
