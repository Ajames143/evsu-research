/**
 * Spreadsheet-safe export helpers, shared by every module's export.
 */

/**
 * Neutralise spreadsheet formula injection.
 *
 * Excel and LibreOffice evaluate any cell whose text starts with =, +, - or @
 * as a formula. Proposal titles, instructor names, departments and funding
 * sources are user-controlled free text, so a title of
 * `=HYPERLINK("http://evil","Click")` (or a DDE payload) became live content
 * the moment a coordinator opened the export. Prefixing an apostrophe forces
 * the cell to text; Excel does not display it.
 */
function safeCell(value) {
  if (typeof value !== 'string') return value;
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

const fmtDate = (value) => (value ? new Date(value).toISOString().split('T')[0] : '');

/** A row as { [column.key]: formula-safe value }. */
function exportRow(columns, row) {
  return Object.fromEntries(columns.map(c => [c.key, safeCell(c.value(row))]));
}

/** A stored code as a readable label: `under_review` → `Under Review`. */
const humanize = (value) => (
  typeof value === 'string' && value
    ? value.replace(/[_-]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
    : value
);

/** A money amount to two decimals, still a plain number so spreadsheets can sum it. */
const fmtAmount = (value) => (value === null || value === undefined || value === '' ? null : Number(value).toFixed(2));

/**
 * RFC 4180 CSV, with a BOM so Excel reads UTF-8 (ñ in names).
 *
 * CSV carries no fonts, colours or widths, so the "design" is a letterhead:
 * a few title lines, a blank line, then the table with readable headers.
 *
 * @param {Array<{ header, key, value: (row) => any }>} columns
 * @param {object[]} rows
 * @param {{ title?: string, filters?: Array<[string, string]> }} [meta]
 */
function buildCsv(columns, rows, { title, filters = [] } = {}) {
  const quote = (v) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const preamble = title ? [
    'EASTERN VISAYAS STATE UNIVERSITY',
    quote(`Research Monitoring and Evaluation IMS — ${title}`),
    quote(`Generated: ${new Date().toLocaleString('en-PH', { dateStyle: 'long', timeStyle: 'short' })}`),
    ...(filters.length ? [quote(`Filters: ${filters.map(([k, v]) => `${k}: ${safeCell(String(v))}`).join('; ')}`)] : []),
    `Total records: ${rows.length}`,
    '',
  ] : [];
  const lines = [
    ...preamble,
    columns.map(c => quote(c.header)).join(','),
    ...rows.map(row => exportRow(columns, row)).map(r => columns.map(c => quote(r[c.key])).join(',')),
  ];
  return `﻿${lines.join('\r\n')}\r\n`;
}

module.exports = { safeCell, fmtDate, fmtAmount, humanize, exportRow, buildCsv };
