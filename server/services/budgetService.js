const budget = require('../repositories/budgetRepository');
const NotificationService = require('./notificationService');
const { assertOwnsProposal } = require('./proposalAccess');
const { buildPatch } = require('../core/sqlPatch');
const { BadRequestError, ForbiddenError, NotFoundError } = require('../core/AppError');
const { isScoped, scopedInstructorId, isManager } = require('../utils/scope');

const OWNERSHIP_MESSAGE = 'You can only manage the budget for your own proposals.';
const DECISIONS = ['approved', 'rejected'];

/**
 * Narrows a list to the proposal asked for and, for scoped roles, to the
 * caller's own records.
 */
function scopeList(user, proposalId, baseWhere, ownerColumn) {
  let where = baseWhere;
  const params = [];

  if (proposalId) {
    where += ` AND ${ownerColumn} = ?`;
    params.push(proposalId);
  }
  if (isScoped(user)) {
    where += ' AND rp.instructor_id = ?';
    params.push(scopedInstructorId(user));
  }
  return { where, params };
}

const BudgetService = {
  // ── Budget lines ──────────────────────────────────────────────────────────

  listLines(user, query) {
    const { where, params } = scopeList(user, query.proposal_id || null, 'WHERE bl.deleted_at IS NULL', 'bl.proposal_id');
    return budget.findLines(where, params);
  },

  /** Allocation is an oversight action — the route restricts this to managers. */
  async createLine({ proposal_id, category, allocated_amount, notes }) {
    if (!proposal_id || !category || !category.trim() || allocated_amount === undefined) {
      throw new BadRequestError('proposal_id, category, and allocated_amount are required.');
    }
    if (!Number.isFinite(Number(allocated_amount)) || Number(allocated_amount) <= 0) {
      throw new BadRequestError('allocated_amount must be a finite positive number.');
    }
    const id = await budget.createLine({
      proposalId: proposal_id,
      category: category.trim(),
      allocatedAmount: allocated_amount,
      notes: notes || null,
    });
    return { id, audit: { proposal_id, category, allocated_amount } };
  },

  async updateLine(lineId, { category, allocated_amount, notes }) {
    const line = await budget.findLiveLine(lineId);
    if (!line) throw new NotFoundError('Budget line not found.');

    if (allocated_amount !== undefined) {
      if (!Number.isFinite(Number(allocated_amount)) || Number(allocated_amount) <= 0) {
        throw new BadRequestError('allocated_amount must be a finite positive number.');
      }
    }

    await budget.patchLine(lineId, buildPatch({
      category: category !== undefined ? category.trim() : undefined,
      allocated_amount,
      notes,
    }));
  },

  async deleteLine(lineId) {
    const line = await budget.findLine(lineId);
    if (!line) throw new NotFoundError('Budget line not found.');
    await budget.softDeleteLine(lineId);
  },

  // ── Expenditures ──────────────────────────────────────────────────────────

  listExpenditures(user, query) {
    const { where, params } = scopeList(user, query.proposal_id || null, 'WHERE pe.deleted_at IS NULL', 'pe.proposal_id');
    return budget.findExpenditures(where, params);
  },

  async createExpenditure({ proposal_id, budget_line_id, amount, expense_date, description, reference_no }, user) {
    if (!proposal_id || amount === undefined || !expense_date || !description || !description.trim()) {
      throw new BadRequestError('proposal_id, amount, expense_date, and description are required.');
    }
    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
      throw new BadRequestError('amount must be a finite positive number.');
    }
    // Required on new records only — rows predating migration 065 keep a NULL
    // rather than being backfilled with a number nobody can vouch for.
    const referenceNo = (reference_no || '').trim();
    if (!referenceNo) {
      throw new BadRequestError('reference_no is required — record the voucher, receipt, or purchase order number.');
    }
    await assertOwnsProposal(user, proposal_id, OWNERSHIP_MESSAGE);

    const id = await budget.createExpenditure({
      proposalId: proposal_id,
      budgetLineId: budget_line_id || null,
      amount,
      expenseDate: expense_date,
      description: description.trim(),
      referenceNo,
      recordedBy: user.id,
    });
    return { id, audit: { proposal_id, amount, expense_date, reference_no: referenceNo } };
  },

  async decideExpenditure(expenditureId, { decision }, user) {
    if (!DECISIONS.includes(decision)) {
      throw new BadRequestError('decision must be "approved" or "rejected".');
    }

    const expenditure = await budget.findExpenditureForDecision(expenditureId);
    if (!expenditure) throw new NotFoundError('Expenditure not found.');

    await budget.decideExpenditure(expenditureId, { decision, approvedBy: user.id });

    await NotificationService.notify({
      userId:   expenditure.user_id,
      title:    decision === 'approved' ? 'Expenditure Approved' : 'Expenditure Rejected',
      message:  `Your expenditure "${expenditure.description}" on "${expenditure.title}" was ${decision}.`,
      icon:     'fa-receipt',
      link:     `/research/${expenditure.proposal_id}`,
      category: 'proposal_updates',
    });
  },

  /** Managers may always delete; the owner only while the claim is pending. */
  async deleteExpenditure(expenditureId, user) {
    const expenditure = await budget.findExpenditureOwnership(expenditureId);
    if (!expenditure) throw new NotFoundError('Expenditure not found.');

    const isOwner = expenditure.instructor_id === user.instructor_id;
    const allowed = isManager(user) || (isOwner && expenditure.approval_status === 'pending');
    if (!allowed) throw new ForbiddenError('You can only delete your own pending expenditures.');

    await budget.softDeleteExpenditure(expenditureId);
  },

  // ── Totals ────────────────────────────────────────────────────────────────

  /** Allocated / spent / pending, plus utilisation as a percentage. */
  async summary(proposalId, user) {
    if (!proposalId) throw new BadRequestError('proposal_id is required.');
    await assertOwnsProposal(user, proposalId, OWNERSHIP_MESSAGE);

    const allocated_total = await budget.allocatedTotal(proposalId);
    const spent_total     = await budget.expenditureTotal(proposalId, 'approved');
    const pending_total   = await budget.expenditureTotal(proposalId, 'pending');

    const utilization_pct = allocated_total > 0
      ? Math.round((spent_total / allocated_total) * 10000) / 100
      : 0;

    return { allocated_total, spent_total, pending_total, utilization_pct };
  },
};

module.exports = BudgetService;
