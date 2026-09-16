const { pickProposalFilters } = require('./proposalFilters');

/**
 * How budget lines and expenditures can be filtered.
 *
 * Both hang off a proposal, so the "which research" filters — campus, college,
 * cycle — are the proposal spec's own fields, not copies. The Budget page sends
 * one set of params to both lists: each spec reads the keys it has and ignores
 * the rest, so an expense-date filter narrows expenditures and leaves the
 * allocations it is measured against alone.
 *
 * Aliases: bl = proposal_budget_lines, pe = proposal_expenditures,
 * rp = research_proposals, f = faculty, d = departments.
 */

const APPROVAL_STATUSES = ['pending', 'approved', 'rejected'];

const PROPOSAL_FIELDS = pickProposalFilters(['campus', 'college', 'cycle_year', 'submission_type']);

const BUDGET_LINE_FILTERS = {
  ...PROPOSAL_FIELDS,
  search:      { type: 'text', columns: ['bl.category', 'bl.notes', 'rp.title', 'rp.reference_code'] },
  proposal_id: { type: 'int', column: 'bl.proposal_id', min: 1 },
  category:    { type: 'string', column: 'bl.category' },
};

const EXPENDITURE_FILTERS = {
  ...PROPOSAL_FIELDS,
  search: {
    type: 'text',
    columns: ['pe.description', 'pe.reference_no', 'rp.title', 'rp.reference_code'],
  },
  proposal_id:     { type: 'int', column: 'pe.proposal_id', min: 1 },
  // An expenditure's category is the budget line it is charged to.
  category:        { type: 'string', column: 'bl.category' },
  approval_status: { type: 'enum', column: 'pe.approval_status', values: APPROVAL_STATUSES },
  spent:  { type: 'dateRange', column: 'pe.expense_date', from: 'date_from', to: 'date_to' },
  amount: { type: 'range', column: 'pe.amount', min: 'amount_min', max: 'amount_max' },
};

module.exports = { BUDGET_LINE_FILTERS, EXPENDITURE_FILTERS, APPROVAL_STATUSES };
