const { BaseRepository } = require('../data/BaseRepository');
const { CAMPUS_EXPR, COLLEGE_EXPR } = require('../domain/proposalFilters');
const { periodExpr } = require('../core/analytics');

// `where` in the list and analytics queries comes from domain/budgetFilters,
// which assumes these aliases.
const LINES_FROM = `FROM proposal_budget_lines bl
       JOIN research_proposals rp ON bl.proposal_id = rp.id
       JOIN faculty f ON f.id = rp.instructor_id
       JOIN departments d ON d.id = f.department_id`;

const EXPENDITURES_FROM = `FROM proposal_expenditures pe
       JOIN research_proposals rp ON pe.proposal_id = rp.id
       JOIN faculty f ON f.id = rp.instructor_id
       JOIN departments d ON d.id = f.department_id
       LEFT JOIN proposal_budget_lines bl ON pe.budget_line_id = bl.id AND pe.proposal_id = bl.proposal_id`;

/** What expenditure analytics can break spending down by. */
const EXPENDITURE_BREAKDOWNS = {
  approval_status: 'pe.approval_status',
  category:        "COALESCE(NULLIF(bl.category, ''), 'Uncategorised')",
  campus:          CAMPUS_EXPR,
  college:         COLLEGE_EXPR,
};

/** Budget lines and expenditures for a proposal. */
class BudgetRepository extends BaseRepository {
  constructor() {
    super('proposal_budget_lines');
  }

  // ── Budget lines ──────────────────────────────────────────────────────────

  findLines(where, params) {
    return this.rows(
      `SELECT bl.*, rp.title AS proposal_title
       ${LINES_FROM}
       ${where}
       ORDER BY bl.created_at DESC`,
      params
    );
  }

  async createLine({ proposalId, category, allocatedAmount, notes }) {
    const result = await this.run(
      `INSERT INTO proposal_budget_lines (proposal_id, category, allocated_amount, notes, created_at, updated_at)
       SELECT id, ?, ?, ?, NOW(), NOW()
       FROM research_proposals WHERE id = ? AND deleted_at IS NULL`,
      [category, allocatedAmount, notes, proposalId]
    );
    return result.insertId;
  }

  findLiveLine(lineId) {
    return this.row(
      `SELECT rp.instructor_id FROM proposal_budget_lines bl
       JOIN research_proposals rp ON rp.id = bl.proposal_id
       WHERE bl.id = ? AND bl.deleted_at IS NULL AND rp.deleted_at IS NULL`,
      [lineId]
    );
  }

  patchLine(lineId, { clause, params }) {
    return this.run(
      `UPDATE proposal_budget_lines SET ${clause}
       WHERE id = ? AND deleted_at IS NULL
         AND EXISTS (SELECT 1 FROM research_proposals rp WHERE rp.id = proposal_budget_lines.proposal_id AND rp.deleted_at IS NULL)`,
      [...params, lineId]
    );
  }

  softDeleteLine(lineId) {
    return this.patchLine(lineId, { clause: 'deleted_at = NOW(), updated_at = NOW()', params: [] });
  }

  // ── Expenditures ──────────────────────────────────────────────────────────

  findExpenditures(where, params, { limit = null } = {}) {
    return this.rows(
      `SELECT pe.*, rp.title AS proposal_title, rp.reference_code AS proposal_reference_code,
              bl.category AS budget_line_category,
              ${CAMPUS_EXPR} AS campus, ${COLLEGE_EXPR} AS college
       ${EXPENDITURES_FROM}
       ${where}
       ORDER BY pe.expense_date DESC, pe.id DESC
       ${limit ? 'LIMIT ?' : ''}`,
      limit ? [...params, limit] : params
    );
  }

  /** approval_status is forced to 'pending' here — never taken from the client. */
  async createExpenditure({ proposalId, budgetLineId, amount, expenseDate, description, referenceNo, recordedBy }) {
    const result = await this.run(
      `INSERT INTO proposal_expenditures
         (proposal_id, budget_line_id, amount, expense_date, description, reference_no, recorded_by, approval_status, created_at, updated_at)
       SELECT rp.id, bl.id, ?, ?, ?, ?, ?, 'pending', NOW(), NOW()
       FROM research_proposals rp
       LEFT JOIN proposal_budget_lines bl ON bl.id = ? AND bl.proposal_id = rp.id AND bl.deleted_at IS NULL
       WHERE rp.id = ? AND rp.deleted_at IS NULL AND (? IS NULL OR bl.id IS NOT NULL)`,
      [amount, expenseDate, description, referenceNo, recordedBy, budgetLineId, proposalId, budgetLineId]
    );
    return result.insertId;
  }

  /** An expenditure plus the account to notify of the decision. */
  findLiveExpenditure(expenditureId) {
    return this.row(
      `SELECT pe.proposal_id, pe.description, pe.approval_status, rp.title, rp.instructor_id, i.user_id
       FROM proposal_expenditures pe
       JOIN research_proposals rp ON pe.proposal_id = rp.id
       JOIN faculty i ON rp.instructor_id = i.id
       WHERE pe.id = ? AND pe.deleted_at IS NULL AND rp.deleted_at IS NULL`,
      [expenditureId]
    );
  }

  decideExpenditure(expenditureId, { decision, approvedBy }) {
    return this.run(
      `UPDATE proposal_expenditures pe
       JOIN research_proposals rp ON rp.id = pe.proposal_id
       SET pe.approval_status = ?, pe.approved_by = ?, pe.approved_at = NOW(), pe.updated_at = NOW()
       WHERE pe.id = ? AND pe.deleted_at IS NULL AND rp.deleted_at IS NULL AND pe.approval_status = 'pending'`,
      [decision, approvedBy, expenditureId]
    );
  }

  softDeleteExpenditure(expenditureId, { pendingOnly }) {
    return this.run(
      `UPDATE proposal_expenditures pe
       JOIN research_proposals rp ON rp.id = pe.proposal_id
       SET pe.deleted_at = NOW(), pe.updated_at = NOW()
       WHERE pe.id = ? AND pe.deleted_at IS NULL AND rp.deleted_at IS NULL
         AND (? = 0 OR pe.approval_status = 'pending')`,
      [expenditureId, pendingOnly ? 1 : 0]
    );
  }

  // ── Analytics ─────────────────────────────────────────────────────────────

  /** Allocation total and line count for a filtered set of lines. */
  lineTotals(where, params) {
    return this.row(
      `SELECT COUNT(*) AS line_count, COUNT(DISTINCT bl.proposal_id) AS proposals,
              SUM(bl.allocated_amount) AS allocated
       ${LINES_FROM}
       ${where}`,
      params
    );
  }

  /** Allocation per budget-line category. */
  allocatedByCategory(where, params, limit) {
    return this.rows(
      `SELECT COALESCE(NULLIF(bl.category, ''), 'Uncategorised') AS bucket,
              COUNT(*) AS count, SUM(bl.allocated_amount) AS sum
       ${LINES_FROM}
       ${where}
       GROUP BY bucket
       ORDER BY sum DESC
       LIMIT ?`,
      [...params, limit]
    );
  }

  /** Expenditure count and amount by approval status, for a filtered set. */
  expenditureTotals(where, params) {
    return this.row(
      `SELECT COUNT(*) AS count,
              SUM(CASE WHEN pe.approval_status = 'approved' THEN pe.amount END) AS approved,
              SUM(CASE WHEN pe.approval_status = 'pending'  THEN pe.amount END) AS pending,
              SUM(CASE WHEN pe.approval_status = 'rejected' THEN pe.amount END) AS rejected,
              SUM(pe.approval_status = 'pending') AS pending_count
       ${EXPENDITURES_FROM}
       ${where}`,
      params
    );
  }

  /** Expenditure count and amount per value of one breakdown (a key of EXPENDITURE_BREAKDOWNS). */
  expendituresBy(dimension, where, params, limit) {
    const expr = EXPENDITURE_BREAKDOWNS[dimension];
    if (!expr) throw new Error(`Unknown expenditure breakdown "${dimension}".`);
    return this.rows(
      `SELECT ${expr} AS bucket, COUNT(*) AS count, SUM(pe.amount) AS sum
       ${EXPENDITURES_FROM}
       ${where}
       GROUP BY bucket
       HAVING bucket IS NOT NULL
       ORDER BY sum DESC
       LIMIT ?`,
      [...params, limit]
    );
  }

  /** Expenditures per period of expense_date. */
  expenditureTrend(grouping, where, params) {
    return this.rows(
      `SELECT ${periodExpr(grouping, 'pe.expense_date')} AS period, COUNT(*) AS count, SUM(pe.amount) AS sum
       ${EXPENDITURES_FROM}
       ${where}
       GROUP BY period
       ORDER BY period`,
      params
    );
  }

  /** Distinct line categories the caller can see, for the filter control. */
  categories(where, params) {
    return this.rows(
      `SELECT bl.category AS bucket, COUNT(*) AS count
       ${LINES_FROM}
       ${where}
       GROUP BY bl.category
       ORDER BY bl.category`,
      params
    );
  }

  // ── Per-proposal totals ───────────────────────────────────────────────────

  allocatedTotal(proposalId) {
    return this.value(
      'SELECT COALESCE(SUM(allocated_amount), 0) AS allocated_total FROM proposal_budget_lines WHERE proposal_id = ? AND deleted_at IS NULL',
      [proposalId]
    );
  }

  expenditureTotal(proposalId, approvalStatus) {
    return this.value(
      'SELECT COALESCE(SUM(amount), 0) AS total FROM proposal_expenditures WHERE proposal_id = ? AND approval_status = ? AND deleted_at IS NULL',
      [proposalId, approvalStatus]
    );
  }
}

module.exports = new BudgetRepository();
