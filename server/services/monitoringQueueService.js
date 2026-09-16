const queue = require('../repositories/monitoringQueueRepository');
const { parsePagination, buildMeta } = require('../core/pagination');
const { THRESHOLDS, REASONS, REASON_KEYS, isReason, toQueueItem } = require('../domain/monitoringQueue');
const { VERIFIABLE_TYPES } = require('../domain/verification');

/** Each reason's query. Run only the ones asked for. */
const LOADERS = {
  overdue_completion:      () => queue.overdueCompletion(),
  overdue_milestone:       () => queue.overdueMilestones(),
  no_progress_update:      () => queue.noProgressUpdate(THRESHOLDS.noProgress),
  completed_no_paper:      () => queue.completedNoPaper(),
  reviewed_no_publication: () => queue.reviewedNoPublication(THRESHOLDS.noPublication),
  tech_transfer_idle:      () => queue.techTransferIdle(THRESHOLDS.techTransferIdle),
  review_stalled:          () => queue.reviewStalled(THRESHOLDS.reviewStalled),
  awaiting_verification:   () => queue.verificationBacklog('for_verification', 'awaiting_verification', THRESHOLDS.verificationWait),
  update_cycle_overdue:    () => queue.updateCycleOverdue(),
  returned_not_corrected:  () => queue.verificationBacklog('returned', 'returned_not_corrected', THRESHOLDS.returnedIdle),
};

/** Where the record is opened from the queue. */
function linkFor(item) {
  if (item.record_type === 'proposal') return `/research/${item.record_id}`;
  if (item.record_type === 'faculty') return '/update-cycles';
  return VERIFIABLE_TYPES[item.record_type]?.link || '/dashboard';
}

async function loadItems(reasons) {
  const results = await Promise.all(reasons.map(key => LOADERS[key]()));
  return results.flat().map(row => {
    const item = toQueueItem(row);
    return { ...item, link: linkFor(item) };
  });
}

const MonitoringQueueService = {
  /**
   * The follow-up list, longest-waiting first. The rule set is bounded (one row
   * per live record per reason), so the rows are merged and paged in memory.
   */
  async list(query) {
    const pagination = parsePagination(query, { defaultPerPage: 25, maxPerPage: 100 });
    const reasons = isReason(query.reason) ? [query.reason] : REASON_KEYS;
    const owner = query.owner === 'orme' || query.owner === 'faculty' ? query.owner : null;
    const search = typeof query.search === 'string' ? query.search.trim().toLowerCase() : '';

    let items = await loadItems(owner ? reasons.filter(k => REASONS[k].owner === owner) : reasons);
    if (search) {
      items = items.filter(i => `${i.title} ${i.faculty_name}`.toLowerCase().includes(search));
    }
    items.sort((a, b) => b.days - a.days || a.key.localeCompare(b.key));

    const data = items.slice(pagination.offset, pagination.offset + pagination.perPage);
    return { data, meta: buildMeta(items.length, pagination) };
  },

  /** Count per reason for the filter chips and the sidebar badge. */
  async summary() {
    const items = await loadItems(REASON_KEYS);
    const byReason = Object.fromEntries(REASON_KEYS.map(k => [k, 0]));
    for (const item of items) byReason[item.reason] += 1;

    return {
      total: items.length,
      by_reason: REASON_KEYS.map(key => ({
        reason: key, label: REASONS[key].label, owner: REASONS[key].owner, count: byReason[key],
      })),
      thresholds: THRESHOLDS,
    };
  },
};

module.exports = MonitoringQueueService;
