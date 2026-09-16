const ExcelJS = require('exceljs');
const { safeCell, fmtDate, humanize, exportRow, buildCsv } = require('./csv');

/**
 * Renders a report as an .xlsx workbook.
 *
 * Spreadsheet formatting is a delivery concern, not a reporting rule, so it
 * lives here rather than in the service that gathers the figures.
 */

// EVSU maroon, matching --color-primary on the web app.
const BRAND = 'FF7C3338';
const BRAND_LIGHT = 'FFF6EBEC';
const STRIPE = 'FFFAF7F7';
const BORDER = 'FFD9D2D3';
const MUTED = 'FF6B6B6B';

const PESO = '"₱"#,##0.00';
const DECIMAL = '#,##0.0';
const INTEGER = '#,##0';

// Column widths follow the longest value, within these bounds (in characters).
const MIN_WIDTH = 10;
const MAX_WIDTH = 60;

const thin = { style: 'thin', color: { argb: BORDER } };
const CELL_BORDER = { top: thin, left: thin, bottom: thin, right: thin };

/**
 * @param {object} report — { summary, byDepartment, proposals, filters }
 *   `filters` is an optional list of [label, value] pairs shown under the title.
 * @returns {ExcelJS.Workbook}
 */
function buildProposalsWorkbook({ summary, byDepartment, proposals, filters = [] }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'EVSU RMEIMS';
  workbook.created = new Date();

  addTableSheet(workbook, {
    name: 'Summary',
    title: 'Proposal Summary',
    filters,
    columns: [
      { header: 'Metric', key: 'metric' },
      { header: 'Value', key: 'value' },
    ],
    rows: [
      { metric: 'Total Proposals', value: summary.total, numFmt: INTEGER },
      { metric: 'Approval Rate', value: summary.approval_rate == null ? null : summary.approval_rate / 100, numFmt: '0.0%' },
      { metric: 'Avg. Budget', value: summary.avg_budget, numFmt: PESO },
      { metric: 'Avg. Duration (days)', value: summary.avg_duration_days, numFmt: DECIMAL },
      { metric: 'Avg. Review Time (days)', value: summary.avg_review_days, numFmt: DECIMAL },
      { metric: 'Avg. Completion Time (days)', value: summary.avg_completion_days, numFmt: DECIMAL },
    ],
  });

  addTableSheet(workbook, {
    name: 'By Department',
    title: 'Proposals by Department',
    filters,
    columns: [
      { header: 'Department', key: 'department' },
      { header: 'Total', key: 'total', numFmt: INTEGER },
      { header: 'Completed', key: 'completed', numFmt: INTEGER },
      { header: 'Approved', key: 'approved', numFmt: INTEGER },
      { header: 'Pending', key: 'pending', numFmt: INTEGER },
      { header: 'Completion Rate (%)', key: 'rate', numFmt: DECIMAL },
      { header: 'Total Budget', key: 'total_budget', numFmt: PESO },
    ],
    rows: byDepartment.map(r => ({
      ...r,
      department: safeCell(r.department),
      total: toNumber(r.total),
      completed: toNumber(r.completed),
      approved: toNumber(r.approved),
      pending: toNumber(r.pending),
      rate: toNumber(r.rate),
      total_budget: toNumber(r.total_budget),
    })),
    totals: ['total', 'completed', 'approved', 'pending', 'total_budget'],
  });

  addTableSheet(workbook, {
    name: 'Proposals',
    title: 'Research Proposals',
    filters,
    columns: PROPOSAL_EXPORT_COLUMNS,
    rows: proposals.map(proposalExportRow),
  });

  return workbook;
}

const toNumber = (v) => (v === null || v === undefined || v === '' ? null : Number(v));

/**
 * One styled sheet: a title block, a maroon header row, striped bordered
 * rows, frozen headers, an auto-filter, and widths sized to the content.
 */
function addTableSheet(workbook, { name, title, filters, columns, rows, totals = [] }) {
  const sheet = workbook.addWorksheet(name, {
    properties: { tabColor: { argb: BRAND } },
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 },
  });
  sheet.columns = columns.map(({ key }) => ({ key }));
  const lastCol = columns.length;

  // ── Title block ──
  const addBanner = (text, font, height) => {
    const row = sheet.addRow([text]);
    sheet.mergeCells(row.number, 1, row.number, Math.max(lastCol, 2));
    row.font = font;
    row.height = height;
    row.alignment = { vertical: 'middle' };
    return row;
  };
  addBanner('EASTERN VISAYAS STATE UNIVERSITY', { bold: true, size: 14, color: { argb: BRAND } }, 22);
  addBanner(`Research Monitoring and Evaluation IMS — ${title}`, { bold: true, size: 12 }, 18);
  addBanner(`Generated ${new Date().toLocaleString('en-PH', { dateStyle: 'long', timeStyle: 'short' })}`, { italic: true, size: 9, color: { argb: MUTED } }, 15);
  if (filters.length) {
    addBanner(`Filters: ${filters.map(([k, v]) => `${k}: ${safeCell(String(v))}`).join('  •  ')}`, { size: 9, color: { argb: MUTED } }, 15);
  }
  sheet.addRow([]);

  // ── Header row ──
  const header = sheet.addRow(columns.map(c => c.header));
  header.height = 22;
  header.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = CELL_BORDER;
  });
  const headerRow = header.number;

  // ── Data rows ──
  rows.forEach((data, i) => {
    const row = sheet.addRow(data);
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      if (colNumber > lastCol) return;
      const col = columns[colNumber - 1];
      const numFmt = col.numFmt || data.numFmt;
      if (numFmt && typeof cell.value === 'number') cell.numFmt = numFmt;
      cell.border = CELL_BORDER;
      cell.alignment = { vertical: 'top', wrapText: true, horizontal: typeof cell.value === 'number' ? 'right' : 'left' };
      if (i % 2 === 1) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: STRIPE } };
    });
  });

  // ── Totals row ──
  if (totals.length && rows.length) {
    const first = headerRow + 1;
    const last = headerRow + rows.length;
    const values = { [columns[0].key]: 'Total' };
    const row = sheet.addRow(values);
    columns.forEach((col, idx) => {
      const cell = row.getCell(idx + 1);
      if (totals.includes(col.key)) {
        const letter = sheet.getColumn(idx + 1).letter;
        const sum = rows.reduce((acc, r) => acc + (Number(r[col.key]) || 0), 0);
        cell.value = { formula: `SUM(${letter}${first}:${letter}${last})`, result: sum };
        if (col.numFmt) cell.numFmt = col.numFmt;
        cell.alignment = { horizontal: 'right' };
      }
      cell.font = { bold: true, color: { argb: BRAND } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND_LIGHT } };
      cell.border = { ...CELL_BORDER, top: { style: 'medium', color: { argb: BRAND } } };
    });
  }

  sheet.views = [{ state: 'frozen', ySplit: headerRow, showGridLines: false }];
  if (rows.length) {
    sheet.autoFilter = { from: { row: headerRow, column: 1 }, to: { row: headerRow + rows.length, column: lastCol } };
  }
  sheet.pageSetup.printTitlesRow = `${headerRow}:${headerRow}`;

  autoFitColumns(sheet, columns, headerRow);
  return sheet;
}

/** Sizes each column to its longest header or value, rows below the title block only. */
function autoFitColumns(sheet, columns, headerRow) {
  columns.forEach((col, idx) => {
    let longest = 0;
    sheet.getColumn(idx + 1).eachCell({ includeEmpty: false }, (cell, rowNumber) => {
      if (rowNumber < headerRow) return;
      longest = Math.max(longest, displayLength(cell, col.numFmt));
    });
    // +3 leaves room for the auto-filter arrow on the header.
    sheet.getColumn(idx + 1).width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, longest + 3));
  });
}

function displayLength(cell, numFmt) {
  const { value } = cell;
  if (value === null || value === undefined) return 0;
  if (typeof value === 'number') {
    const fmt = cell.numFmt || numFmt;
    const decimals = fmt && fmt.includes('.0') ? 2 : 0;
    const text = value.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    return text.length + (fmt === PESO ? 1 : 0);
  }
  if (typeof value === 'object' && 'result' in value) return displayLength({ value: value.result, numFmt: cell.numFmt }, numFmt);
  // Multi-line text is as wide as its longest line.
  return Math.max(...String(value).split(/\r?\n/).map(line => line.length));
}

/**
 * One row per proposal — shared by the workbook's Proposals sheet and the CSV
 * export, so the two formats cannot list different columns.
 */
const PROPOSAL_EXPORT_COLUMNS = [
  { header: 'Reference Code', key: 'reference_code', value: r => r.reference_code },
  { header: 'Title',          key: 'title',          value: r => r.title },
  { header: 'Type',           key: 'submission_type', value: r => humanize(r.submission_type) },
  { header: 'Researcher',     key: 'researcher',     value: r => [r.first_name, r.last_name].filter(Boolean).join(' ') },
  { header: 'Department',     key: 'department',     value: r => r.department },
  { header: 'Campus',         key: 'campus',         value: r => r.campus },
  { header: 'College',        key: 'college',        value: r => r.college },
  { header: 'Cycle',          key: 'cycle',          value: r => (r.cycle_year && r.quarter ? `${r.cycle_year} Q${r.quarter}` : '') },
  { header: 'Stage',          key: 'stage',          value: r => humanize(r.stage) },
  { header: 'Budget',         key: 'budget',         numFmt: PESO, value: r => (r.budget === null ? null : Number(r.budget)) },
  { header: 'Funding Source', key: 'funding_source', value: r => r.funding_source },
  { header: 'Created At',     key: 'created_at',     value: r => fmtDate(r.created_at) },
  { header: 'Submitted At',   key: 'submitted_at',   value: r => fmtDate(r.submitted_at) },
  { header: 'Approved At',    key: 'approved_at',    value: r => fmtDate(r.approved_at) },
  { header: 'Start Date',     key: 'start_date',     value: r => fmtDate(r.start_date) },
  { header: 'End Date',       key: 'end_date',       value: r => fmtDate(r.end_date) },
];

/** A proposal as an export row, every text cell made formula-safe. */
const proposalExportRow = (row) => exportRow(PROPOSAL_EXPORT_COLUMNS, row);

/** The Dashboard's recent proposals as a one-sheet workbook. */
function buildRecentProposalsWorkbook(rows) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'EVSU RMEIMS';
  workbook.created = new Date();
  const columns = [
    { header: 'Title',      key: 'title',        value: r => r.title },
    { header: 'Researcher', key: 'researcher',   value: r => [r.first_name, r.last_name].filter(Boolean).join(' ') },
    { header: 'Department', key: 'department',   value: r => r.department },
    { header: 'Stage',      key: 'stage',        value: r => humanize(r.stage) },
    { header: 'Submitted',  key: 'submitted_at', value: r => fmtDate(r.submitted_at) },
  ];
  addTableSheet(workbook, {
    name: 'Recent Proposals',
    title: 'Recent Proposals',
    filters: [],
    columns,
    rows: rows.map(r => exportRow(columns, r)),
  });
  return workbook;
}

const buildProposalsCsv = (proposals, filters) =>
  buildCsv(PROPOSAL_EXPORT_COLUMNS, proposals, { title: 'Research Proposals', filters });

module.exports = { buildProposalsWorkbook, buildRecentProposalsWorkbook, buildProposalsCsv };
