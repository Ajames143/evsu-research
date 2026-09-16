const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { exportLimiter } = require('../middleware/rateLimiter');
const BudgetController = require('../controllers/budgetController');

/**
 * Budget routes — allocation lines and the expenditures charged against them.
 *
 * Allocation is an oversight action, so budget lines are manager-only; a
 * researcher records expenditures against their own proposal and a manager
 * approves them.
 */
router.use(verifyToken);

const managers = requireRole('admin', 'coordinator');
const recorders = requireRole('faculty', 'admin', 'coordinator');

router.get('/lines', BudgetController.listLines);
router.post('/lines',        managers, auditLog('create', 'budget_line'), BudgetController.createLine);
router.patch('/lines/:id',   managers, auditLog('update', 'budget_line'), BudgetController.updateLine);
router.delete('/lines/:id',  managers, auditLog('delete', 'budget_line'), BudgetController.deleteLine);

router.get('/expenditures', BudgetController.listExpenditures);
router.post('/expenditures', recorders, auditLog('create', 'expenditure'), BudgetController.createExpenditure);
router.patch('/expenditures/:id/approve', managers,  auditLog('update', 'expenditure'), BudgetController.decideExpenditure);
router.delete('/expenditures/:id',        recorders, auditLog('delete', 'expenditure'), BudgetController.deleteExpenditure);

router.get('/summary', BudgetController.summary);

// Filtered like the two lists above, and role-scoped the same way in the service.
router.get('/analytics',      BudgetController.analytics);
router.get('/filter-options', BudgetController.filterOptions);
router.get('/export', exportLimiter, BudgetController.exportExpenditures);

module.exports = router;
