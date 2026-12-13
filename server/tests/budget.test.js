jest.mock('../repositories/budgetRepository', () => ({
  createLine: jest.fn(),
  findLiveLine: jest.fn(),
  patchLine: jest.fn(),
  softDeleteLine: jest.fn(),
  createExpenditure: jest.fn(),
  findLiveExpenditure: jest.fn(),
  decideExpenditure: jest.fn(),
  softDeleteExpenditure: jest.fn(),
  findLines: jest.fn(),
  findExpenditures: jest.fn(),
}));
jest.mock('../repositories/proposalRepository', () => ({ findEditable: jest.fn() }));
jest.mock('../repositories/orgScopeRepository', () => ({ findFacultyOrg: jest.fn() }));
jest.mock('../services/notificationService', () => ({ notify: jest.fn() }));

const budget = require('../repositories/budgetRepository');
const proposals = require('../repositories/proposalRepository');
const org = require('../repositories/orgScopeRepository');
const notifications = require('../services/notificationService');
const BudgetService = require('../services/budgetService');

const coordinator = { id: 10, role: 'coordinator', scope_campus: 'Main', scope_college: 'Science' };
const admin = { id: 1, role: 'admin' };
const project = { instructor_id: 25 };
const expenditure = { ...project, approval_status: 'pending', user_id: 50, proposal_id: 3 };
const claim = { proposal_id: 3, budget_line_id: 8, amount: '25', expense_date: '2026-04-10', description: 'Supplies', reference_no: 'A-1' };

beforeEach(() => {
  jest.resetAllMocks();
  proposals.findEditable.mockResolvedValue(project);
  budget.findLiveLine.mockResolvedValue(project);
  budget.findLiveExpenditure.mockResolvedValue(expenditure);
});

test('checks campus and college for every coordinator budget write', async () => {
  org.findFacultyOrg.mockResolvedValue({ campus: 'Main', college: 'Engineering' });

  await expect(BudgetService.createLine({ proposal_id: 3, category: 'Supplies', allocated_amount: 25 }, coordinator)).rejects.toMatchObject({ status: 403 });
  await expect(BudgetService.updateLine(8, { category: 'Supplies' }, coordinator)).rejects.toMatchObject({ status: 403 });
  await expect(BudgetService.deleteLine(8, coordinator)).rejects.toMatchObject({ status: 403 });
  await expect(BudgetService.createExpenditure(claim, coordinator)).rejects.toMatchObject({ status: 403 });
  await expect(BudgetService.decideExpenditure(4, { decision: 'approved' }, coordinator)).rejects.toMatchObject({ status: 403 });
  await expect(BudgetService.deleteExpenditure(4, coordinator)).rejects.toMatchObject({ status: 403 });

  for (const write of [budget.createLine, budget.patchLine, budget.softDeleteLine, budget.createExpenditure, budget.decideExpenditure, budget.softDeleteExpenditure]) {
    expect(write).not.toHaveBeenCalled();
  }
});

test('rejects an unavailable budget line and accepts a claim with no line', async () => {
  budget.createExpenditure.mockResolvedValueOnce(0).mockResolvedValueOnce(4);
  await expect(BudgetService.createExpenditure(claim, admin))
    .rejects.toMatchObject({ status: 400, message: 'The budget line must be active and belong to this proposal.' });
  await expect(BudgetService.createExpenditure({ ...claim, budget_line_id: '' }, admin))
    .resolves.toMatchObject({ id: 4 });
  expect(budget.createExpenditure).toHaveBeenLastCalledWith(expect.objectContaining({ budgetLineId: null }));
});

test('reports the saved decision and notifies only once when two decisions overlap', async () => {
  org.findFacultyOrg.mockResolvedValue({ campus: 'Main', college: 'Science' });
  budget.findLiveExpenditure
    .mockResolvedValueOnce(expenditure)
    .mockResolvedValueOnce(expenditure)
    .mockResolvedValue({ ...expenditure, approval_status: 'approved' });
  budget.decideExpenditure.mockResolvedValueOnce({ affectedRows: 1 }).mockResolvedValueOnce({ affectedRows: 0 });
  const [first, second] = await Promise.allSettled([
    BudgetService.decideExpenditure(4, { decision: 'approved' }, coordinator),
    BudgetService.decideExpenditure(4, { decision: 'rejected' }, coordinator),
  ]);

  expect(first.status).toBe('fulfilled');
  expect(second.reason).toMatchObject({ status: 409, details: { approval_status: 'approved' } });
  expect(notifications.notify).toHaveBeenCalledTimes(1);
});

test('applies the active-project filter to budget lists and exports', async () => {
  budget.findExpenditures.mockResolvedValue([]);
  await BudgetService.listLines(admin, {});
  await BudgetService.listExpenditures(admin, {});
  await BudgetService.exportExpenditures(admin, {});
  expect(budget.findLines).toHaveBeenCalledWith(expect.stringContaining('rp.deleted_at IS NULL'), []);
  expect(budget.findExpenditures).toHaveBeenNthCalledWith(1, expect.stringContaining('rp.deleted_at IS NULL'), []);
  expect(budget.findExpenditures).toHaveBeenNthCalledWith(2, expect.stringContaining('rp.deleted_at IS NULL'), [], expect.any(Object));
});
