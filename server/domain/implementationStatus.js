/**
 * Implementation status of approved research, per the Version 1 spec:
 *
 *   not_started   approved, not yet marked ongoing
 *   on_schedule   ongoing, progress keeping up with the time elapsed
 *   delayed       ongoing, progress well behind the time elapsed
 *   due_soon      ongoing, end date within DUE_SOON_DAYS
 *   past_due      ongoing (or never started) after its end date
 *   completed / suspended / terminated — recorded stages
 *
 * Only Suspended and Terminated are stored; the rest are read from the dates
 * and progress, comparing the current date with the expected end date.
 */
const IMPLEMENTATION_LABELS = Object.freeze({
  not_started: 'Not Started',
  on_schedule: 'Ongoing – On Schedule',
  delayed:     'Ongoing – Delayed',
  due_soon:    'Due Soon',
  past_due:    'Past Due',
  completed:   'Completed',
  suspended:   'Suspended',
  terminated:  'Terminated',
});

const DUE_SOON_DAYS = 30;
/** Percentage points progress may trail the time elapsed before it reads as delayed. */
const DELAY_TOLERANCE = 15;

const DAY = 24 * 60 * 60 * 1000;
const dateOnly = (v) => (v ? String(v instanceof Date ? v.toISOString() : v).slice(0, 10) : null);

/**
 * @param {{ stage, start_date?, end_date?, progress_percent? }} research
 * @param {string} today YYYY-MM-DD
 * @returns {string|null} a key of IMPLEMENTATION_LABELS, or null before approval
 */
function implementationStatus(research, today = new Date().toISOString().slice(0, 10)) {
  const { stage } = research;
  if (['completed', 'suspended', 'terminated'].includes(stage)) return stage;
  if (!['approved', 'ongoing'].includes(stage)) return null;

  const end = dateOnly(research.end_date);
  if (end && end < today) return 'past_due';
  if (stage === 'approved') return 'not_started';
  if (!end) return 'on_schedule';

  const daysLeft = Math.round((Date.parse(end) - Date.parse(today)) / DAY);
  if (daysLeft <= DUE_SOON_DAYS) return 'due_soon';

  const start = dateOnly(research.start_date);
  const progress = research.progress_percent === null || research.progress_percent === undefined
    ? null : Number(research.progress_percent);
  if (start && progress !== null && start < today) {
    const expected = ((Date.parse(today) - Date.parse(start)) / (Date.parse(end) - Date.parse(start))) * 100;
    if (progress + DELAY_TOLERANCE < expected) return 'delayed';
  }
  return 'on_schedule';
}

module.exports = { IMPLEMENTATION_LABELS, DUE_SOON_DAYS, DELAY_TOLERANCE, implementationStatus };
