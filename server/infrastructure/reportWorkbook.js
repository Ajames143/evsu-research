const ExcelJS = require('exceljs');

/**
 * Renders a report as an .xlsx workbook.
 *
 * Spreadsheet formatting is a delivery concern, not a reporting rule, so it
 * lives here rather than in the service that gathers the figures.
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

/**
 * @param {object} report — { summary, byDepartment, proposals }
 * @returns {ExcelJS.Workbook}
 */
function buildProposalsWorkbook({ summary, byDepartment, proposals }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'EVSU RMEIMS';
  workbook.created = new Date();

  const summarySheet = workbook.addWorksheet('Summary');
  summarySheet.columns = [
    { header: 'Metric', key: 'metric', width: 28 },
    { header: 'Value', key: 'value', width: 18 },
  ];
  summarySheet.addRows([
    { metric: 'Total Proposals', value: summary.total },
    { metric: 'Approval Rate (%)', value: summary.approval_rate },
    { metric: 'Avg. Budget', value: summary.avg_budget },
    { metric: 'Avg. Duration (days)', value: summary.avg_duration_days },
    { metric: 'Avg. Review Time (days)', value: summary.avg_review_days },
    { metric: 'Avg. Completion Time (days)', value: summary.avg_completion_days },
  ]);
  summarySheet.getRow(1).font = { bold: true };

  const deptSheet = workbook.addWorksheet('By Department');
  deptSheet.columns = [
    { header: 'Department', key: 'department', width: 28 },
    { header: 'Total', key: 'total', width: 10 },
    { header: 'Completed', key: 'completed', width: 12 },
    { header: 'Approved', key: 'approved', width: 12 },
    { header: 'Pending', key: 'pending', width: 10 },
    { header: 'Completion Rate (%)', key: 'rate', width: 18 },
    { header: 'Total Budget', key: 'total_budget', width: 16 },
  ];
  deptSheet.addRows(byDepartment.map(r => ({ ...r, department: safeCell(r.department) })));
  deptSheet.getRow(1).font = { bold: true };

  const proposalsSheet = workbook.addWorksheet('Proposals');
  proposalsSheet.columns = [
    { header: 'Title', key: 'title', width: 40 },
    { header: 'Instructor', key: 'instructor', width: 22 },
    { header: 'Department', key: 'department', width: 24 },
    { header: 'Stage', key: 'stage', width: 18 },
    { header: 'Budget', key: 'budget', width: 14 },
    { header: 'Funding Source', key: 'funding_source', width: 18 },
    { header: 'Created At', key: 'created_at', width: 14 },
    { header: 'Submitted At', key: 'submitted_at', width: 14 },
    { header: 'Approved At', key: 'approved_at', width: 14 },
    { header: 'Start Date', key: 'start_date', width: 14 },
    { header: 'End Date', key: 'end_date', width: 14 },
  ];
  proposalsSheet.addRows(proposals.map(r => ({
    title: safeCell(r.title),
    instructor: safeCell([r.first_name, r.last_name].filter(Boolean).join(' ')),
    department: safeCell(r.department),
    stage: r.stage,
    budget: r.budget,
    funding_source: safeCell(r.funding_source),
    created_at: fmtDate(r.created_at),
    submitted_at: fmtDate(r.submitted_at),
    approved_at: fmtDate(r.approved_at),
    start_date: fmtDate(r.start_date),
    end_date: fmtDate(r.end_date),
  })));
  proposalsSheet.getRow(1).font = { bold: true };

  return workbook;
}

module.exports = { buildProposalsWorkbook, safeCell };
