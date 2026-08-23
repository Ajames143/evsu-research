const {
  weightedTotal, bandedRecommendation,
} = require('../utils/reviewPanel');

jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));

describe('weightedTotal', () => {
  it('is 100 when every criterion is scored at its maximum', () => {
    const criteria = [
      { id: 1, weight: 60, max_score: 5 },
      { id: 2, weight: 40, max_score: 5 },
    ];
    expect(weightedTotal(criteria, new Map([[1, 5], [2, 5]]))).toBe(100);
  });

  it('is 0 when every criterion is scored at zero', () => {
    const criteria = [{ id: 1, weight: 100, max_score: 5 }];
    expect(weightedTotal(criteria, new Map([[1, 0]]))).toBe(0);
  });

  it('keeps rubrics with different score ranges comparable', () => {
    // 4/5 and 8/10 are the same proportion, so each contributes 80% of its
    // weight — the whole reason the formula divides before weighting.
    const criteria = [
      { id: 1, weight: 50, max_score: 5 },
      { id: 2, weight: 50, max_score: 10 },
    ];
    expect(weightedTotal(criteria, new Map([[1, 4], [2, 8]]))).toBe(80);
  });

  it('weights criteria unequally, in proportion to their weight', () => {
    // Full marks on the 80-weight row, nothing on the 20-weight row.
    const criteria = [
      { id: 1, weight: 80, max_score: 5 },
      { id: 2, weight: 20, max_score: 5 },
    ];
    expect(weightedTotal(criteria, new Map([[1, 5], [2, 0]]))).toBe(80);
  });

  it('ignores a criterion with no score rather than counting it as zero', () => {
    // Route-level validation refuses a partial sheet; this only guarantees the
    // arithmetic does not silently invent a zero if one ever reaches here.
    const criteria = [
      { id: 1, weight: 50, max_score: 5 },
      { id: 2, weight: 50, max_score: 5 },
    ];
    expect(weightedTotal(criteria, new Map([[1, 5]]))).toBe(50);
  });

  it('rounds to two decimals', () => {
    const criteria = [{ id: 1, weight: 100, max_score: 3 }];
    expect(weightedTotal(criteria, new Map([[1, 1]]))).toBe(33.33);
  });
});

describe('bandedRecommendation', () => {
  const settings = { bandApprove: 80, bandRevise: 60 };

  it('suggests approve at or above the approve band', () => {
    expect(bandedRecommendation(80, settings)).toBe('approve');
    expect(bandedRecommendation(95.5, settings)).toBe('approve');
  });

  it('suggests revise between the two bands', () => {
    expect(bandedRecommendation(79.99, settings)).toBe('revise');
    expect(bandedRecommendation(60, settings)).toBe('revise');
  });

  it('suggests reject below the revise band', () => {
    expect(bandedRecommendation(59.99, settings)).toBe('reject');
    expect(bandedRecommendation(0, settings)).toBe('reject');
  });
});
