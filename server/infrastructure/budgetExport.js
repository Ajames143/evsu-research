const { buildCsv, fmtDate, fmtAmount, humanize } = require('./csv');

/** One row per expenditure in the Budget page's CSV export. */
const EXPENDITURE_EXPORT_COLUMNS = [
  { header: 'Expense Date',      key: 'expense_date',   value: r => fmtDate(r.expense_date) },
  { header: 'Description',       key: 'description',    value: r => r.description },
  { header: 'Voucher / Receipt', key: 'reference_no',   value: r => r.reference_no },
  { header: 'Category',          key: 'category',       value: r => r.budget_line_category },
  { header: 'Amount (PHP)',      key: 'amount',         value: r => fmtAmount(r.amount) },
  { header: 'Status',            key: 'approval_status', value: r => humanize(r.approval_status) },
  { header: 'Reference Code',    key: 'proposal_reference_code', value: r => r.proposal_reference_code },
  { header: 'Proposal',          key: 'proposal_title', value: r => r.proposal_title },
  { header: 'Campus',            key: 'campus',         value: r => r.campus },
  { header: 'College',           key: 'college',        value: r => r.college },
];

const buildExpendituresCsv = (rows, filters) =>
  buildCsv(EXPENDITURE_EXPORT_COLUMNS, rows, { title: 'Budget Expenditures', filters });

module.exports = { buildExpendituresCsv };
