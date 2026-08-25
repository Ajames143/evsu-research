const router = require('express').Router();
const { authenticate, requireRole } = require('../middleware/auth');
const CategoryController = require('../controllers/categoryController');

/**
 * Research category routes.
 *
 * Routing table only: path, guards, handler. The rules live in
 * services/categoryService.js and the SQL in repositories/categoryRepository.js.
 */
router.use(authenticate);

router.get('/',    CategoryController.list);
router.post('/',   requireRole('admin'), CategoryController.create);
router.put('/:id', requireRole('admin'), CategoryController.update);
router.delete('/:id', requireRole('admin'), CategoryController.retire);

router.get('/proposal/:proposalId', CategoryController.listForProposal);
router.put('/proposal/:proposalId', CategoryController.setForProposal);

module.exports = router;
