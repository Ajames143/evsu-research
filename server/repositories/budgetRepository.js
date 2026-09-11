const { BaseRepository } = require('../data/BaseRepository');

/** Budget lines and expenditures for a proposal. */
class BudgetRepository extends BaseRepository {
  constructor() {
    super('proposal_budget_lines');
  }

  // ── Budget lines ──────────────────────────────────────────────────────────

  findLines(where, params) {
    return this.rows(
      `SELECT bl.*, rp.title AS proposal_title
       FROM proposal_budget_lines bl
       JOIN research_proposals rp ON bl.proposal_id = rp.id
       ${where}
       ORDER BY bl.created_at DESC`,
      params
    );
  }

  async createLine({ proposalId, category, allocatedAmount, notes }) {
    const result = await this.run(
      `INSERT INTO proposal_budget_lines (proposal_id, category, allocated_amount, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, NOW(), NOW())`,
      [proposalId, category, allocatedAmount, notes]
    );
    return result.insertId;
  }

  findLiveLine(lineId) {
    return this.row('SELECT id FROM proposal_budget_lines WHERE id = ? AND deleted_at IS NULL', [lineId]);
  }

  findLine(lineId) {
    return this.row('SELECT id FROM proposal_budget_lines WHERE id = ?', [lineId]);
  }

  patchLine(lineId, { clause, params }) {
    return this.run(`UPDATE proposal_budget_lines SET ${clause} WHERE id = ?`, [...params, lineId]);
  }

  softDeleteLine(lineId) {
    return this.run(
      'UPDATE proposal_budget_lines SET deleted_at = NOW(), updated_at = NOW() WHERE id = ?',
      [lineId]
    );
  }

  // ── Expenditures ──────────────────────────────────────────────────────────

  findExpenditures(where, params) {
    return this.rows(
      `SELECT pe.*, rp.title AS proposal_title, bl.category AS budget_line_category
       FROM proposal_expenditures pe
       JOIN research_proposals rp ON pe.proposal_id = rp.id
       LEFT JOIN proposal_budget_lines bl ON pe.budget_line_id = bl.id
       ${where}
       ORDER BY pe.expense_date DESC`,
      params
    );
  }

  /** approval_status is forced to 'pending' here — never taken from the client. */
  async createExpenditure({ proposalId, budgetLineId, amount, expenseDate, description, referenceNo, recordedBy }) {
    const result = await this.run(
      `INSERT INTO proposal_expenditures
         (proposal_id, budget_line_id, amount, expense_date, description, reference_no, recorded_by, approval_status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', NOW(), NOW())`,
      [proposalId, budgetLineId, amount, expenseDate, description, referenceNo, recordedBy]
    );
    return result.insertId;
  }

  /** An expenditure plus the account to notify of the decision. */
  findExpenditureForDecision(expenditureId) {
    return this.row(
      `SELECT pe.proposal_id, pe.description, rp.title, i.user_id
       FROM proposal_expenditures pe
       JOIN research_proposals rp ON pe.proposal_id = rp.id
       JOIN faculty i ON rp.instructor_id = i.id
       WHERE pe.id = ? AND pe.deleted_at IS NULL`,
      [expenditureId]
    );
  }

  decideExpenditure(expenditureId, { decision, approvedBy }) {
    return this.run(
      'UPDATE proposal_expenditures SET approval_status = ?, approved_by = ?, approved_at = NOW(), updated_at = NOW() WHERE id = ?',
      [decision, approvedBy, expenditureId]
    );
  }

  /** Approval status plus owner — everything the delete rule needs. */
  findExpenditureOwnership(expenditureId) {
    return this.row(
      `SELECT pe.approval_status, rp.instructor_id
       FROM proposal_expenditures pe
       JOIN research_proposals rp ON pe.proposal_id = rp.id
       WHERE pe.id = ?`,
      [expenditureId]
    );
  }

  softDeleteExpenditure(expenditureId) {
    return this.run(
      'UPDATE proposal_expenditures SET deleted_at = NOW(), updated_at = NOW() WHERE id = ?',
      [expenditureId]
    );
  }

  // ── Totals ────────────────────────────────────────────────────────────────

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
