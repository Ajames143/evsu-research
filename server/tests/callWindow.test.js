const db = require('../config/db');
jest.mock('../config/db', () => ({ query: jest.fn() }));

const { findClosedWindow } = require('../utils/callWindow');

describe('findClosedWindow', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reports a window whose deadline has passed', async () => {
    db.query.mockResolvedValue([[{ deadline_date: '2026-08-21', days_past: 3 }]]);

    const closed = await findClosedWindow(2026, 3, 'proposal');

    expect(closed).not.toBeNull();
    expect(closed.message).toContain('3rd Quarter 2026 R&D Proposal Hearing');
    expect(closed.message).toContain('2026-08-21');
  });

  it('keeps the deadline day itself open', async () => {
    db.query.mockResolvedValue([[{ deadline_date: '2026-08-21', days_past: 0 }]]);
    expect(await findClosedWindow(2026, 3, 'proposal')).toBeNull();
  });

  it('treats a quarter with no published call as open', async () => {
    // 1st and 2nd Quarter have no schedule row yet — they must stay usable.
    db.query.mockResolvedValue([[]]);
    expect(await findClosedWindow(2026, 1, 'proposal')).toBeNull();
  });

  it('does not query at all when no window was given', async () => {
    expect(await findClosedWindow(null, null, 'proposal')).toBeNull();
    expect(db.query).not.toHaveBeenCalled();
  });

  it('measures the cut-off with the database clock, not a client date', async () => {
    db.query.mockResolvedValue([[]]);

    await findClosedWindow(2026, 3, 'proposal');

    expect(db.query.mock.calls[0][0]).toContain('DATEDIFF(CURDATE(), deadline_date)');
    expect(db.query.mock.calls[0][0]).toContain('is_published = 1');
  });

  it('runs on the caller\'s connection so it can sit inside a transaction', async () => {
    const conn = { query: jest.fn().mockResolvedValue([[]]) };

    await findClosedWindow(2026, 3, 'proposal', conn);

    expect(conn.query).toHaveBeenCalled();
    expect(db.query).not.toHaveBeenCalled();
  });
});
