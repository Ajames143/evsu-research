jest.mock('../config/db', () => ({ query: jest.fn(), getConnection: jest.fn() }));
jest.mock('../repositories/monitoringQueueRepository', () => ({
  overdueCompletion:     jest.fn(),
  overdueMilestones:     jest.fn(),
  noProgressUpdate:      jest.fn(),
  completedNoPaper:      jest.fn(),
  reviewedNoPublication: jest.fn(),
  techTransferIdle:      jest.fn(),
  reviewStalled:         jest.fn(),
  verificationBacklog:   jest.fn(),
  updateCycleOverdue:    jest.fn(),
}));

jest.mock('../services/monitoringSettingsService', () => ({
  getThresholds: jest.fn(() => Promise.resolve(require('../domain/monitoringQueue').THRESHOLDS)),
}));

const queue = require('../repositories/monitoringQueueRepository');
const MonitoringQueueService = require('../services/monitoringQueueService');
const { toQueueItem, THRESHOLDS, REASON_KEYS } = require('../domain/monitoringQueue');

const row = (over = {}) => ({
  reason: 'overdue_completion', record_type: 'proposal', record_id: 4, title: 'Flood Risk',
  faculty_id: 7, first_name: 'Ana', last_name: 'Cruz', department: 'CE', days: 45, detail: null,
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  for (const fn of Object.values(queue)) fn.mockResolvedValue([]);
});

describe('toQueueItem', () => {
  it('describes each reason with its days', () => {
    expect(toQueueItem(row()).description).toBe('Expected completion date exceeded by 45 days');
    expect(toQueueItem(row({ reason: 'overdue_milestone', days: 1, detail: 'Workshop' })).description)
      .toBe('Milestone "Workshop" overdue by 1 day');
    expect(toQueueItem(row({ reason: 'review_stalled', days: 40, detail: 'in_house_review' })).description)
      .toBe('Waiting at "In-House Review" for 40 days');
    expect(toQueueItem(row({ reason: 'reviewed_no_publication', days: 240 })).description)
      .toMatch(/^In-house review completed 8 months ago/);
  });

  it('names who has to act', () => {
    expect(toQueueItem(row()).owner).toBe('faculty');
    expect(toQueueItem(row({ reason: 'awaiting_verification', detail: 'Publication' })).owner).toBe('orme');
  });
});

describe('MonitoringQueueService.list', () => {
  it('merges every rule, longest-waiting first, with links', async () => {
    queue.overdueCompletion.mockResolvedValue([row({ days: 10 })]);
    queue.verificationBacklog.mockImplementation((status, reason) => Promise.resolve(
      status === 'for_verification'
        ? [row({ reason, record_type: 'publication', record_id: 9, days: 30, detail: 'Publication' })]
        : []
    ));

    const { data, meta } = await MonitoringQueueService.list({});

    expect(meta.total).toBe(2);
    expect(data.map(d => d.reason)).toEqual(['awaiting_verification', 'overdue_completion']);
    expect(data[0].link).toBe('/publications');
    expect(data[1].link).toBe('/research/4');
  });

  it('passes the thresholds to the rules that take them', async () => {
    await MonitoringQueueService.list({});
    expect(queue.noProgressUpdate).toHaveBeenCalledWith(THRESHOLDS.noProgress);
    expect(queue.reviewStalled).toHaveBeenCalledWith(THRESHOLDS.reviewStalled);
    expect(queue.verificationBacklog).toHaveBeenCalledWith('returned', 'returned_not_corrected', THRESHOLDS.returnedIdle);
  });

  it('runs only the requested reason', async () => {
    await MonitoringQueueService.list({ reason: 'overdue_milestone' });
    expect(queue.overdueMilestones).toHaveBeenCalled();
    expect(queue.overdueCompletion).not.toHaveBeenCalled();
  });

  it('filters by who has to act and by search', async () => {
    queue.overdueCompletion.mockResolvedValue([row(), row({ record_id: 5, title: 'Mangrove Mapping', last_name: 'Lim' })]);

    const orme = await MonitoringQueueService.list({ owner: 'orme' });
    expect(queue.overdueCompletion).not.toHaveBeenCalled();
    expect(orme.meta.total).toBe(0);

    const found = await MonitoringQueueService.list({ search: 'mangrove' });
    expect(found.data.map(d => d.record_id)).toEqual([5]);
  });
});

describe('MonitoringQueueService.summary', () => {
  it('counts every reason, including the empty ones', async () => {
    queue.overdueMilestones.mockResolvedValue([row({ reason: 'overdue_milestone' }), row({ reason: 'overdue_milestone', record_id: 5 })]);

    const summary = await MonitoringQueueService.summary();

    expect(summary.total).toBe(2);
    expect(summary.by_reason).toHaveLength(REASON_KEYS.length);
    expect(summary.by_reason.find(r => r.reason === 'overdue_milestone').count).toBe(2);
  });
});
