const router = require('express').Router();
const { body } = require('express-validator');
const { authenticate } = require('../middleware/auth');
const { auditLog } = require('../middleware/auditLog');
const AuthorController = require('../controllers/authorController');

/** Author roster routes for a submission. */
router.use(authenticate);

const addValidator = [
  body('name').trim().notEmpty().withMessage('Name is required').isLength({ max: 150 }),
  body('email').optional({ checkFalsy: true }).isEmail().normalizeEmail(),
  body('affiliation').optional().trim().isLength({ max: 150 }),
  body('instructor_id').optional({ checkFalsy: true }).isInt().toInt(),
];

router.get('/proposal/:proposalId', AuthorController.listForProposal);
router.post('/proposal/:proposalId',
  addValidator,
  auditLog('create', 'submission_author'),
  AuthorController.addCoAuthor);

router.put('/proposal/:proposalId/order', AuthorController.reorder);

router.patch('/:id',  auditLog('update', 'submission_author'), AuthorController.update);
router.delete('/:id', auditLog('delete', 'submission_author'), AuthorController.remove);

module.exports = router;
