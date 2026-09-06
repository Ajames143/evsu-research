/**
 * Unit tests for CallScheduleService.sendDueScheduled()
 *
 * Verifies the atomic-claim pattern introduced to prevent the double-email
 * race condition (slow dispatch / restart mid-dispatch re-queuing the same
 * announcement).
 *
 * Strategy: mock the repository so that claimSend's affectedRows can be
 * set per-test, and assert on whether dispatch (NotificationService +
 * EmailService) is reached and whether unclaimSend is called on failure.
 */

// ── Infrastructure mocks ────────────────────────────────────────────────────

jest.mock('../config/db', () => ({ query: jest.fn() }));

jest.mock('../utils/logger', () => ({
  logger: { error: jest.fn(), info: jest.fn(), warn: jest.fn() },
}));

// Keep node-cron inert (reminderService schedules at require-time).
jest.mock('node-cron', () => ({ schedule: jest.fn() }));

// ── Domain mocks ─────────────────────────────────────────────────────────────

const mockRepository = {
  findDueScheduledSends:  jest.fn(),
  claimSend:              jest.fn(),
  unclaimSend:            jest.fn(),
  findFacultyRecipients:  jest.fn(),
};

jest.mock('../repositories/callScheduleRepository', () => mockRepository);

jest.mock('../services/notificationService', () => ({
  notifyBulk: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../services/emailService', () => ({
  callScheduleAnnouncement: jest.fn().mockResolvedValue(true),
}));

jest.mock('../utils/callWindow', () => ({
  listOpenWindows: jest.fn().mockResolvedValue([]),
}));

// ── Helpers ──────────────────────────────────────────────────────────────────

const NotificationService = require('../services/notificationService');
const EmailService        = require('../services/emailService');
const CallScheduleService = require('../services/callScheduleService');

/** A minimal due schedule row. */
const makeRow = (id = 1) => ({
  id,
  cycle_year:        2026,
  quarter:           3,
  submission_type:   'proposal',
  activity_start:    '2026-09-16',
  activity_end:      '2026-09-17',
  deadline_date:     '2026-08-21',
  host:              'Tanauan Campus',
  host_campuses:     '["Tanauan Campus"]',
  host_institutions: '["School of Technology"]',
  notes:             null,
  is_published:      1,
  scheduled_send_at: '2026-09-01T08:00',
  sent_at:           null,
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('CallScheduleService.sendDueScheduled — atomic claim', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    // Provide one recipient so dispatch() passes the "no faculty" early-return
    // and actually reaches NotificationService.notifyBulk.
    mockRepository.findFacultyRecipients.mockResolvedValue([
      { id: 99, email: 'faculty@evsu.edu.ph', first_name: 'Test', last_name: 'User' },
    ]);
    mockRepository.unclaimSend.mockResolvedValue({ affectedRows: 1 });
  });

  // ── 1. Happy path ──────────────────────────────────────────────────────────

  it('claims the row then dispatches when affectedRows = 1', async () => {
    const row = makeRow(1);
    mockRepository.findDueScheduledSends.mockResolvedValue([row]);
    mockRepository.claimSend.mockResolvedValue({ affectedRows: 1 });

    const count = await CallScheduleService.sendDueScheduled();

    expect(mockRepository.claimSend).toHaveBeenCalledWith(1);
    // dispatch reaches the notification layer
    expect(NotificationService.notifyBulk).toHaveBeenCalledTimes(1);
    expect(count).toBe(1);
    expect(mockRepository.unclaimSend).not.toHaveBeenCalled();
  });

  // ── 2. Lost race ──────────────────────────────────────────────────────────

  it('skips dispatch when claimSend returns affectedRows = 0 (another tick claimed it)', async () => {
    const row = makeRow(2);
    mockRepository.findDueScheduledSends.mockResolvedValue([row]);
    mockRepository.claimSend.mockResolvedValue({ affectedRows: 0 });

    const count = await CallScheduleService.sendDueScheduled();

    expect(mockRepository.claimSend).toHaveBeenCalledWith(2);
    expect(NotificationService.notifyBulk).not.toHaveBeenCalled();
    expect(EmailService.callScheduleAnnouncement).not.toHaveBeenCalled();
    expect(count).toBe(0);
  });

  // ── 3. Dispatch failure ───────────────────────────────────────────────────

  it('un-claims the row and re-throws when dispatch fails', async () => {
    const row = makeRow(3);
    const dispatchError = new Error('SMTP connection refused');

    mockRepository.findDueScheduledSends.mockResolvedValue([row]);
    mockRepository.claimSend.mockResolvedValue({ affectedRows: 1 });
    // With a real recipient, notifyBulk is now reachable — make it throw.
    NotificationService.notifyBulk.mockRejectedValueOnce(dispatchError);

    await expect(CallScheduleService.sendDueScheduled()).rejects.toThrow('SMTP connection refused');

    // unclaimSend must be called so the next cron tick can retry
    expect(mockRepository.unclaimSend).toHaveBeenCalledWith(3);
  });

  // ── 4. Mixed batch ────────────────────────────────────────────────────────

  it('dispatches only the row this tick claimed when two are due simultaneously', async () => {
    const rowA = makeRow(10);  // this tick wins
    const rowB = makeRow(11);  // another tick already claimed this one

    mockRepository.findDueScheduledSends.mockResolvedValue([rowA, rowB]);
    mockRepository.claimSend
      .mockResolvedValueOnce({ affectedRows: 1 })  // rowA: claimed
      .mockResolvedValueOnce({ affectedRows: 0 }); // rowB: lost race

    const count = await CallScheduleService.sendDueScheduled();

    expect(mockRepository.claimSend).toHaveBeenCalledTimes(2);
    // notifyBulk fires exactly once — for rowA only
    expect(NotificationService.notifyBulk).toHaveBeenCalledTimes(1);
    expect(count).toBe(1);
  });
});
