/**
 * Helpers for the Call for Proposals calendar (call_schedules).
 *
 * Shared by the Call page and the submission form so a deadline is worded and
 * counted identically in both places.
 *
 * Dates arrive from /api/call-schedules as plain YYYY-MM-DD strings — the API
 * formats them in SQL precisely so no timezone shifts them — and are parsed
 * here as *local* calendar days. `new Date('2026-09-16')` is parsed as UTC
 * midnight, which renders as the 15th anywhere west of Greenwich.
 */

export function parseDay(iso) {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'];

/** "August 21, 2026" */
export function formatDay(iso) {
  const d = parseDay(iso);
  return d ? `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : '—';
}

/** "September 16-17, 2026" — collapsed the way the published call table writes it. */
export function formatDayRange(startIso, endIso) {
  const start = parseDay(startIso);
  if (!start) return '—';
  const end = parseDay(endIso);
  const head = `${MONTHS[start.getMonth()]} ${start.getDate()}`;
  if (!end || end.getTime() === start.getTime()) return `${head}, ${start.getFullYear()}`;
  if (end.getFullYear() !== start.getFullYear()) {
    return `${head}, ${start.getFullYear()} – ${MONTHS[end.getMonth()]} ${end.getDate()}, ${end.getFullYear()}`;
  }
  const tail = end.getMonth() === start.getMonth()
    ? `${end.getDate()}`
    : `${MONTHS[end.getMonth()]} ${end.getDate()}`;
  return `${head}-${tail}, ${end.getFullYear()}`;
}

/** "August 21, 2026, 7:00 AM" — scheduled_send_at/sent_at, which carry a time. */
export function formatDateTime(value) {
  if (!value) return '—';
  const d = new Date(value.replace(' ', 'T'));
  if (Number.isNaN(d.getTime())) return '—';
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}, ` +
    d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

/** Midnight today on the client — only the fallback when the API's date is missing. */
function localToday() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * How the submission window stands today: the deadline is the date faculty
 * must have submitted by, so "closed" means past it — not past the activity.
 * `todayIso` is the server's CURDATE(), so every user counts down from the
 * same clock as the deadline the reminder job fires on.
 */
export function deadlineStatus(deadlineIso, todayIso) {
  const deadline = parseDay(deadlineIso);
  if (!deadline) return null;
  const today = parseDay(todayIso) || localToday();
  const days = Math.round((deadline - today) / 86400000);

  if (days < 0)   return { tone: 'closed', days, label: `Closed ${-days === 1 ? 'yesterday' : `${-days} days ago`}` };
  if (days === 0) return { tone: 'urgent', days, label: 'Deadline is today' };
  if (days <= 14) return { tone: 'urgent', days, label: `${days} day${days === 1 ? '' : 's'} left` };
  return { tone: 'open', days, label: `${days} days left` };
}

export const DEADLINE_TONE_COLOR = {
  open:   'var(--color-success)',
  urgent: 'var(--color-warning)',
  closed: 'var(--color-danger)',
};
