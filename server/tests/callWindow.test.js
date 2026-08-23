const db = require('../config/db');
jest.mock('../config/db', () => ({ query: jest.fn() }));

const { findInactiveWindow, listOpenWindows } = require('../utils/callWindow');

describe('findInactiveWindow', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reports a window whose deadline has passed', async () => {
    db.query.mockResolvedValue([[{ deadline_date: '2026-08-21', days_past: 3 }]]);

    const inactive = await findInactiveWindow(2026, 3, 'proposal');

    expect(inactive).not.toBeNull();
    expect(inactive.reason).toBe('closed');
    expect(inactive.message).toContain('3rd Quarter 2026 R&D Proposal Hearing');
    expect(inactive.message).toContain('2026-08-21');
  });

  it('keeps the deadline day itself open', async () => {
    db.query.mockResolvedValue([[{ deadline_date: '2026-08-21', days_past: 0 }]]);
    expect(await findInactiveWindow(2026, 3, 'proposal')).toBeNull();
  });

  it('refuses a quarter with no published call', async () => {
    db.query.mockResolvedValue([[]]);

    const inactive = await findInactiveWindow(2026, 1, 'proposal');

    expect(inactive.reason).toBe('no_call');
    expect(inactive.message).toContain('no open call');
  });

  it('keeps a published call with no deadline set open', async () => {
    db.query.mockResolvedValue([[{ deadline_date: null, days_past: null }]]);
    expect(await findInactiveWindow(2026, 2, 'complete_paper')).toBeNull();
  });

  it('refuses, without querying, when no window was given', async () => {
    const inactive = await findInactiveWindow(null, null, 'proposal');

    expect(inactive.reason).toBe('no_window');
    expect(db.query).not.toHaveBeenCalled();
  });

  it('measures the cut-off with the database clock, not a client date', async () => {
    db.query.mockResolvedValue([[]]);

    await findInactiveWindow(2026, 3, 'proposal');

    expect(db.query.mock.calls[0][0]).toContain('DATEDIFF(CURDATE(), deadline_date)');
    expect(db.query.mock.calls[0][0]).toContain('is_published = 1');
  });

  it('runs on the caller\'s connection so it can sit inside a transaction', async () => {
    const conn = { query: jest.fn().mockResolvedValue([[]]) };

    await findInactiveWindow(2026, 3, 'proposal', conn);

    expect(conn.query).toHaveBeenCalled();
    expect(db.query).not.toHaveBeenCalled();
  });
});

describe('listOpenWindows', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns only published windows whose deadline has not passed', async () => {
    db.query.mockResolvedValue([[{ cycle_year: 2026, quarter: 3, submission_type: 'proposal' }]]);

    const windows = await listOpenWindows();

    expect(windows).toHaveLength(1);
    const sql = db.query.mock.calls[0][0];
    expect(sql).toContain('is_published = 1');
    expect(sql).toContain('DATEDIFF(CURDATE(), deadline_date) <= 0');
  });

  it('is empty when nothing is open', async () => {
    db.query.mockResolvedValue([[]]);
    expect(await listOpenWindows()).toEqual([]);
  });
});
