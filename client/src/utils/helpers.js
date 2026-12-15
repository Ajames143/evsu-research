/* ============================================================
   Shared Helpers — RMEIMS
   Consolidated utility functions used across multiple components.
   ============================================================ */

import { AVATAR_COLORS } from './constants';

/**
 * Returns a human-readable time-ago string from a date string.
 * e.g., "just now", "5 min ago", "3 days ago"
 */
export function timeAgo(dateStr) {
  if (!dateStr) return '—';
  const diff = (Date.now() - new Date(dateStr)) / 1000;
  if (diff < 60)    return 'just now';
  if (diff < 3600)  return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) {
    const h = Math.floor(diff / 3600);
    return `${h} hour${h > 1 ? 's' : ''} ago`;
  }
  const d = Math.floor(diff / 86400);
  if (d < 30)  return `${d} day${d > 1 ? 's' : ''} ago`;
  const m = Math.floor(d / 30);
  if (m < 12)  return `${m} month${m > 1 ? 's' : ''} ago`;
  const y = Math.floor(m / 12);
  return `${y} year${y > 1 ? 's' : ''} ago`;
}

/**
 * Returns initials from first + last name.
 * e.g., ("John", "Doe") => "JD"
 */
export function getInitials(first, last) {
  return ((first?.[0] || '') + (last?.[0] || '')).toUpperCase() || '?';
}

/**
 * Deterministic avatar background color from a name string.
 */
export function avatarColor(name = '') {
  const idx = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length;
  return AVATAR_COLORS[idx];
}

/**
 * Format a budget value as Philippine Peso.
 * e.g., 150000 => "₱150,000"
 */
export function formatBudget(v) {
  if (!v || v === '0' || Number(v) === 0) return '—';
  return '₱' + Number(v).toLocaleString();
}

/**
 * Format a date string to a localized short date.
 * e.g., "2026-08-07" => "Aug 7, 2026"
 */
export function formatDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
  });
}

/**
 * A stored code as readable text: 'under_review' → 'Under Review'. Use a
 * label map when one exists; this is the fallback so a code never shows raw.
 */
export function humanize(code) {
  if (!code) return '—';
  return String(code).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Truncate a string to a max length with ellipsis.
 */
export function truncate(str, maxLen = 60) {
  if (!str) return '';
  return str.length > maxLen ? str.substring(0, maxLen) + '…' : str;
}

/**
 * Sequential display row number for a list, always starting at 1 with no gaps.
 * Independent of the database primary key, so deleted records never leave a
 * hole in the numbering. Continues across pages when `meta` is supplied
 * (e.g. page 2 of 20-per-page rows starts at 21).
 *
 * @param {number} index  Zero-based index of the row within the current page.
 * @param {object} [meta] Pagination meta ({ page, per_page }) from the API.
 */
export function rowNumber(index, meta) {
  const page = Number(meta?.page) || 1;
  const perPage = Number(meta?.per_page) || 0;
  return (page - 1) * perPage + index + 1;
}

/**
 * A finished complete paper: one ORME has accepted as completed research.
 * It is past review and is not evaluated; proposals always are. A paper that
 * was presented or published elsewhere but is still saved or in review here
 * is not finished yet, so ORME can still record its outcome.
 */
export function isFinishedPaper(record) {
  return record?.submission_type === 'complete_paper'
    && (record.stage === 'completed' || record.status === 'completed');
}
