const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { requireRole, requireResearchFiler } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { strictLimiter, exportLimiter } = require('../middleware/rateLimiter');
const upload = require('../middleware/upload');
const { appErrors } = require('../core/http/handlers');
const ProposalController = require('../controllers/proposalController');
const ResearchLinkController = require('../controllers/researchLinkController');
const OpportunityController = require('../controllers/opportunityController');
const PolicyUtilizationController = require('../controllers/policyUtilizationController');
const ResearchEvaluationController = require('../controllers/researchEvaluationController');

/** Proposal and complete-paper submission routes. */
router.use(verifyToken);

/**
 * `documents` holds the proposal/complete-paper file(s); `endorsement` is a
 * separate single-file field for the college dean / campus director
 * endorsement PDF (proposals only).
 */
const uploadSubmissionFiles = upload.fields([
  { name: 'documents',   maxCount: 5 },
  { name: 'endorsement', maxCount: 1 },
]);

router.get('/', ProposalController.list);
// Declared before GET /:id so these paths aren't captured as ids.
// All three read the same filters as GET / and are role-scoped in the service.
router.get('/analytics',       ProposalController.analytics);
router.get('/filter-options',  ProposalController.filterOptions);
router.get('/export', exportLimiter, ProposalController.export);
router.get('/meta/presenters', ProposalController.listPresenters);
router.get('/documents',       ProposalController.listDocuments);
router.get('/output-records',  ProposalController.outputRecords);
router.get('/check-similar',   ProposalController.checkSimilar);
router.get('/:id',             ProposalController.find);


// Links across one research project (migration 081): complete paper -> proposal,
// publication -> research. Owner or manager; checked per record in the service.
const linkers = requireRole('faculty', 'admin', 'coordinator');
router.get('/:id/links', ResearchLinkController.get);
router.get('/:id/lifecycle', ResearchLinkController.lifecycle);
router.put('/:id/links/parent', linkers, auditLog('link', 'proposal'), ResearchLinkController.setParent);
router.put('/:id/links/publications/:publicationId', linkers, auditLog('link', 'publication'), ResearchLinkController.linkPublication);
router.delete('/:id/links/publications/:publicationId', linkers, auditLog('unlink', 'publication'), ResearchLinkController.unlinkPublication);

// The M&E Officer's evaluations (migration 109). Anyone who may read the
// research sees them; only an author answers a follow-up (checked in the service).
router.get('/:id/evaluations', ResearchEvaluationController.list);
router.post('/:id/evaluations/:evaluationId/response',
  auditLog('respond_evaluation', 'proposal'), ResearchEvaluationController.respond);

// Policy utilization of the research (migration 091). Owner or manager writes.
router.get('/:id/policy-utilizations', PolicyUtilizationController.list);
router.post('/:id/policy-utilizations', linkers, auditLog('create', 'policy_utilization'), PolicyUtilizationController.create);

// Opportunity ratings (migration 083): ORME rates, the researcher suggests.
router.get('/:id/opportunities', OpportunityController.get);
router.put('/:id/opportunities/:dimension', requireRole('admin', 'staff'),
  auditLog('rate_opportunity', 'proposal'), OpportunityController.rate);
router.put('/:id/opportunities/:dimension/suggestion', requireRole('faculty'),
  auditLog('suggest_opportunity', 'proposal'), OpportunityController.suggest);

/**
 * Filing — starting, saving and submitting a draft — is for faculty, and for an
 * admin or coordinator who also has a faculty profile (domain/researchFiling.js).
 *
 * Save a summary draft with an optional quarter. No open call required.
 */
router.post('/quick',
  requireResearchFiler,
  strictLimiter,
  uploadSubmissionFiles,
  auditLog('quick_create', 'proposal'),
  ProposalController.quickCreate);

/** Start the complete paper for the owner's approved, ongoing or completed proposal. */
router.post('/:id/start-paper',
  requireResearchFiler,
  strictLimiter,
  auditLog('start_complete_paper', 'proposal'),
  ProposalController.startCompletePaper);

router.put('/:id/draft-form',
  requireResearchFiler,
  strictLimiter,
  uploadSubmissionFiles,
  auditLog('update', 'proposal'),
  ProposalController.updateDraftForm);

router.post('/',
  requireResearchFiler,
  strictLimiter,
  uploadSubmissionFiles,
  auditLog('create', 'proposal'),
  ProposalController.create);


// Staff and Director are oversight roles: they read proposals, they do not
// rewrite them. Without this guard they could edit any proposal at any stage,
// because the ownership checks in the service only run for faculty.
router.put('/:id',
  requireRole('faculty', 'admin', 'coordinator'),
  auditLog('update', 'proposal'),
  ProposalController.update);

router.patch('/:id/submit',
  requireResearchFiler,
  auditLog('submit', 'proposal'),
  ProposalController.submit);

// Forward-looking research-potential tags — independent metadata, not a
// workflow stage. Staff is intentionally excluded (view-only everywhere else
// per PERMISSIONS in client/src/utils/constants.js); ownership is enforced
// in the service for faculty callers.
router.patch('/:id/flags',
  requireRole('faculty', 'admin', 'coordinator', 'director'),
  auditLog('update_flags', 'proposal'),
  ProposalController.updateFlags);

// Faculty get through only to mark their own approved proposal as ongoing;
// the service refuses them every other action and every other proposal.
router.patch('/:id/status',
  requireRole('admin', 'coordinator', 'faculty'),
  auditLog('status_change', 'proposal'),
  ProposalController.changeStage);

router.delete('/:id',
  requireRole('admin', 'coordinator'),
  auditLog('delete', 'proposal'),
  ProposalController.remove);

router.post('/:id/request-update',
  requireRole('admin', 'coordinator'),
  auditLog('request_progress_update', 'proposal'),
  ProposalController.requestUpdate);

router.use(appErrors);

module.exports = router;
