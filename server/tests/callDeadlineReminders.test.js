const db = require('../config/db');
jest.mock('../config/db', () => ({ query: jest.fn() }));

jest.mock('../services/notificationService', () => ({
  notify: jest.fn().mockResolvedValue(undefined),
  notifyBulk: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../utils/logger', () => ({
  logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() },
}));

// The service schedules a cron job at require time — keep it inert.
jest.mock('node-cron', () => ({ schedule: jest.fn() }));

const NotificationService = require('../services/notificationService');
const ReminderService = require('../services/reminderService');

const schedule = {
  id: 3, cycle_year: 2026, quarter: 3, submission_type: 'proposal',
  deadline_date: '2026-08-21', days_left: 7,
};

/**
 * runDailyReminders() runs every reminder in sequence; the later ones are not
 * under test, so everything after the call-deadline queries resolves empty.
 */
function mockQueries(...responses) {
  db.query.mockReset();
  responses.forEach(r => db.query.mockResolvedValueOnce(r));
  db.query.mockResolvedValue([[]]);
}

describe('Call deadline reminders', () => {
  beforeEach(() => jest.clearAllMocks());

  it('notifies only faculty with nothing submitted in the window', async () => {
    mockQueries(
      [[schedule]],            // due schedules
      [[]],                    // alreadySent
      [[{ id: 11 }, { id: 12 }]], // recipients
      [{ affectedRows: 1 }],   // markSent
    );

    await ReminderService.runDailyReminders();

    expect(NotificationService.notifyBulk).toHaveBeenCalledWith(
      [11, 12],
      expect.objectContaining({
        title: 'Submission Deadline Approaching',
        link: '/research/call',
        message: expect.stringContaining('3rd Quarter 2026 R&D Proposal Hearing'),
      })
    );
    // The recipient query must exclude anyone who already has a non-draft entry.
    expect(db.query.mock.calls[2][0]).toContain('NOT EXISTS');
    expect(db.query.mock.calls[2][0]).toContain("rp.stage <> 'draft'");
    expect(db.query.mock.calls[2][1]).toEqual([2026, 3, 'proposal']);
  });

  it('fires only at fixed countdown points, not every day in the run-up', async () => {
    mockQueries([[]]);

    await ReminderService.runDailyReminders();

    expect(db.query.mock.calls[0][0]).toContain('DATEDIFF(deadline_date, CURDATE()) IN (?)');
    expect(db.query.mock.calls[0][1]).toEqual([[14, 7, 3, 1, 0]]);
  });

  it('skips a schedule already notified today, so a manual re-run is a no-op', async () => {
    mockQueries(
      [[schedule]],
      [[{ id: 1 }]],   // alreadySent → yes
    );

    await ReminderService.runDailyReminders();

    expect(NotificationService.notifyBulk).not.toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ title: 'Submission Deadline Approaching' })
    );
  });

  it('words the last day as "closes today"', async () => {
    mockQueries(
      [[{ ...schedule, days_left: 0 }]],
      [[]],
      [[{ id: 11 }]],
      [{ affectedRows: 1 }],
    );

    await ReminderService.runDailyReminders();

    expect(NotificationService.notifyBulk).toHaveBeenCalledWith(
      [11],
      expect.objectContaining({ message: expect.stringContaining('closes today') })
    );
  });

  it('only considers published schedules that have a deadline', async () => {
    mockQueries([[]]);

    await ReminderService.runDailyReminders();

    expect(db.query.mock.calls[0][0]).toContain('is_published = 1');
    expect(db.query.mock.calls[0][0]).toContain('deadline_date IS NOT NULL');
  });
});
