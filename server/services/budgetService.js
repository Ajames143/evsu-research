const budget = require('../repositories/budgetRepository');
const NotificationService = require('./notificationService');
const { assertOwnsProposal } = require('./proposalAccess');
const OrgScopeService = require('./orgScopeService');
const { buildPatch } = require('../core/sqlPatch');
const { BadRequestError, ConflictError, ForbiddenError, NotFoundError } = require('../core/AppError');
const { toId } = require('../core/ids');
const { isManager } = require('../utils/scope');
const { toWhere, exportFilterLabels } = require('../core/filters');
const { parseTrendGroup, num, percent, toBuckets } = require('../core/analytics');
const { recordConditions } = require('../domain/proposalFilters');
const { BUDGET_LINE_FILTERS, EXPENDITURE_FILTERS } = require('../domain/budgetFilters');
const { buildExpendituresCsv } = require('../infrastructure/budgetExport');

const OWNERSHIP_MESSAGE = 'You can only manage the budget for your own proposals.';
const DECISIONS = ['approved', 'rejected'];

const BREAKDOWN_LIMIT = 10;
const EXPORT_ROW_LIMIT = 5000;
const EXPENDITURE_BREAKDOWNS = ['approval_status', 'category', 'campus', 'college'];

/** Live budget lines matching the query, scoped to what the user may see. */
const lineWhere = (user, query) => {
  const { conditions, params } = recordConditions(user, BUDGET_LINE_FILTERS, query, { base: ['rp.deleted_at IS NULL', 'bl.deleted_at IS NULL'] });
  return { where: toWhere(conditions), params };
};

/** Live expenditures matching the query, scoped to what the user may see. */
const expenditureWhere = (user, query) => {
  const { conditions, params } = recordConditions(user, EXPENDITURE_FILTERS, query, { base: ['rp.deleted_at IS NULL', 'pe.deleted_at IS NULL'] });
  return { where: toWhere(conditions), params };
};

const BudgetService = {
  // ── Budget lines ──────────────────────────────────────────────────────────

  listLines(user, query) {
    const { where, params } = lineWhere(user, query);
    return budget.findLines(where, params);
  },

  /** Allocation is an oversight action — the route restricts this to managers. */
  async createLine({ proposal_id, category, allocated_amount, notes }, user) {
    if (!proposal_id || typeof category !== 'string' || !category.trim() || allocated_amount === undefined) {
      throw new BadRequestError('proposal_id, category, and allocated_amount are required.');
    }
    if (!Number.isFinite(Number(allocated_amount)) || Number(allocated_amount) <= 0) {
      throw new BadRequestError('allocated_amount must be a finite positive number.');
    }
    const proposalId = toId(proposal_id, 'proposal_id');
    await assertOwnsProposal(user, proposalId, OWNERSHIP_MESSAGE);
    const id = await budget.createLine({
      proposalId,
      category: category.trim(),
      allocatedAmount: allocated_amount,
      notes: notes || null,
    });
    if (!id) throw new NotFoundError('Proposal not found.');
    return { id, audit: { proposal_id, category, allocated_amount } };
  },

  async updateLine(lineId, { category, allocated_amount, notes }, user) {
    const line = await budget.findLiveLine(lineId);
    if (!line) throw new NotFoundError('Budget line not found.');
    await OrgScopeService.assertCovers(user, line.instructor_id);

    if (allocated_amount !== undefined) {
      if (!Number.isFinite(Number(allocated_amount)) || Number(allocated_amount) <= 0) {
        throw new BadRequestError('allocated_amount must be a finite positive number.');
      }
    }
    if (category !== undefined && (typeof category !== 'string' || !category.trim())) {
      throw new BadRequestError('category must not be blank.');
    }

    const { affectedRows } = await budget.patchLine(lineId, buildPatch({
      category: category !== undefined ? category.trim() : undefined,
      allocated_amount,
      notes,
    }));
    if (!affectedRows) throw new NotFoundError('Budget line not found.');
  },

  async deleteLine(lineId, user) {
    const line = await budget.findLiveLine(lineId);
    if (!line) throw new NotFoundError('Budget line not found.');
    await OrgScopeService.assertCovers(user, line.instructor_id);
    const { affectedRows } = await budget.softDeleteLine(lineId);
    if (!affectedRows) throw new NotFoundError('Budget line not found.');
  },

  // ── Expenditures ──────────────────────────────────────────────────────────

  listExpenditures(user, query) {
    const { where, params } = expenditureWhere(user, query);
    return budget.findExpenditures(where, params);
  },

  async createExpenditure({ proposal_id, budget_line_id, amount, expense_date, description, reference_no }, user) {
    if (!proposal_id || amount === undefined || !expense_date || typeof description !== 'string' || !description.trim()) {
      throw new BadRequestError('proposal_id, amount, expense_date, and description are required.');
    }
    if (!Number.isFinite(Number(amount)) || Number(amount) <= 0) {
      throw new BadRequestError('amount must be a finite positive number.');
    }
    // Required on new records only — rows predating migration 065 keep a NULL
    // rather than being backfilled with a number nobody can vouch for.
    const referenceNo = typeof reference_no === 'string' ? reference_no.trim() : '';
    if (!referenceNo) {
      throw new BadRequestError('reference_no is required — record the voucher, receipt, or purchase order number.');
    }
    const proposalId = toId(proposal_id, 'proposal_id');
    await assertOwnsProposal(user, proposalId, OWNERSHIP_MESSAGE);
    const budgetLineId = budget_line_id == null || budget_line_id === ''
      ? null : toId(budget_line_id, 'budget_line_id');

    const id = await budget.createExpenditure({
      proposalId,
      budgetLineId,
      amount,
      expenseDate: expense_date,
      description: description.trim(),
      referenceNo,
      recordedBy: user.id,
    });
    if (!id) {
      await assertOwnsProposal(user, proposalId, OWNERSHIP_MESSAGE);
      throw new BadRequestError('The budget line must be active and belong to this proposal.');
    }
    return { id, audit: { proposal_id, amount, expense_date, reference_no: referenceNo } };
  },

  async decideExpenditure(expenditureId, { decision }, user) {
    if (!DECISIONS.includes(decision)) {
      throw new BadRequestError('decision must be "approved" or "rejected".');
    }

    const expenditure = await budget.findLiveExpenditure(expenditureId);
    if (!expenditure) throw new NotFoundError('Expenditure not found.');
    await OrgScopeService.assertCovers(user, expenditure.instructor_id);

    const { affectedRows } = await budget.decideExpenditure(expenditureId, { decision, approvedBy: user.id });
    if (!affectedRows) {
      const current = await budget.findLiveExpenditure(expenditureId);
      if (!current) throw new NotFoundError('Expenditure not found.');
      throw new ConflictError(`This expenditure has already been ${current.approval_status}.`, {
        approval_status: current.approval_status,
      });
    }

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
    const expenditure = await budget.findLiveExpenditure(expenditureId);
    if (!expenditure) throw new NotFoundError('Expenditure not found.');

    await OrgScopeService.assertCovers(user, expenditure.instructor_id);
    const isOwner = expenditure.instructor_id === user.instructor_id;
    const manager = isManager(user);
    const allowed = manager || (isOwner && expenditure.approval_status === 'pending');
    if (!allowed) throw new ForbiddenError('You can only delete your own pending expenditures.');

    const { affectedRows } = await budget.softDeleteExpenditure(expenditureId, { pendingOnly: !manager });
    if (!affectedRows) throw new ConflictError('The expenditure changed before it could be deleted.');
  },

  // ── Analytics, filter options, export ────────────────────────────────────

  /**
   * Allocation against disbursement for the filtered slice. Allocation reads
   * the line filters and spending the expenditure filters, so narrowing by
   * expense date or status measures that spending against the whole allocation.
   */
  async analytics(user, query) {
    const group = parseTrendGroup(query);
    const lines = lineWhere(user, query);
    const spend = expenditureWhere(user, query);

    const [lineTotals, spendTotals, trend, allocatedByCategory, ...breakdowns] = await Promise.all([
      budget.lineTotals(lines.where, lines.params),
      budget.expenditureTotals(spend.where, spend.params),
      budget.expenditureTrend(group, spend.where, spend.params),
      budget.allocatedByCategory(lines.where, lines.params, BREAKDOWN_LIMIT),
      ...EXPENDITURE_BREAKDOWNS.map(key => budget.expendituresBy(key, spend.where, spend.params, BREAKDOWN_LIMIT)),
    ]);

    const allocated = num(lineTotals.allocated) || 0;
    const approved = num(spendTotals.approved) || 0;
    const pending = num(spendTotals.pending) || 0;

    return {
      total: (Number(lineTotals.line_count) || 0) + (Number(spendTotals.count) || 0),
      kpis: [
        { key: 'allocated',   label: 'Allocated',          value: allocated, unit: 'peso' },
        { key: 'approved',    label: 'Disbursed',          value: approved, unit: 'peso' },
        { key: 'pending',     label: 'Pending claims',     value: pending, unit: 'peso' },
        { key: 'remaining',   label: 'Remaining',          value: Math.max(0, allocated - approved), unit: 'peso' },
        { key: 'utilization', label: 'Utilization (BUR)',  value: percent(approved, allocated), unit: '%' },
        { key: 'expenditures', label: 'Expenditures',      value: Number(spendTotals.count) || 0 },
      ],
      byField: {
        allocation_category: toBuckets(allocatedByCategory),
        ...Object.fromEntries(EXPENDITURE_BREAKDOWNS.map((key, i) => [key, toBuckets(breakdowns[i])])),
      },
      trend: {
        group,
        points: trend.map(r => ({ period: r.period, count: Number(r.count), sum: num(r.sum) || 0 })),
      },
    };
  },

  /** Budget-specific filter values. Campus, college and cycle come from GET /proposals/filter-options. */
  async filterOptions(user) {
    const { where, params } = lineWhere(user, {});
    return { category: toBuckets(await budget.categories(where, params)) };
  },

  /** The filtered expenditures as CSV. */
  async exportExpenditures(user, query) {
    const { where, params } = expenditureWhere(user, query);
    const rows = await budget.findExpenditures(where, params, { limit: EXPORT_ROW_LIMIT });
    return { filename: 'expenditures.csv', body: buildExpendituresCsv(rows, exportFilterLabels(query)) };
  },

  // ── Per-proposal totals ───────────────────────────────────────────────────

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
