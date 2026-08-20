const router = require('express').Router();
const db = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { parseId } = require('../utils/parseId');
const NotificationService = require('../services/notificationService');

router.use(verifyToken);

const VALID_DECISIONS = ['approved', 'revision_required', 'rejected'];

// GET /api/ethics?status=&page=&per_page= — full queue (admin/coordinator)
router.get('/', requireRole('admin', 'coordinator'), async (req, res, next) => {
  try {
    const status = req.query.status || null;
    const page    = Math.max(1, parseInt(req.query.page) || 1);
    const perPage = Math.min(parseInt(req.query.per_page) || 20, 100);
    const offset  = (page - 1) * perPage;

    let where = 'WHERE rp.deleted_at IS NULL';
    const params = [];
    if (status) {
      where += " AND COALESCE(per.status, 'not_submitted') = ?";
      params.push(status);
    }

    const [[{ total }]] = await db.query(
      `SELECT COUNT(*) AS total
       FROM research_proposals rp
       LEFT JOIN proposal_ethics_reviews per ON per.proposal_id = rp.id
       ${where}`,
      params
    );

    const [rows] = await db.query(
      `SELECT rp.id AS proposal_id, rp.title, i.first_name, i.last_name,
              COALESCE(per.status, 'not_submitted') AS status,
              per.protocol_number, per.submission_date, per.decision_date, per.remarks
       FROM research_proposals rp
       JOIN faculty i ON rp.instructor_id = i.id
       LEFT JOIN proposal_ethics_reviews per ON per.proposal_id = rp.id
       ${where}
       ORDER BY per.submission_date IS NULL, per.submission_date ASC
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );

    res.json({
      data: rows,
      meta: { total, page, per_page: perPage, last_page: Math.ceil(total / perPage) },
    });
  } catch (err) { next(err); }
});

// GET /api/ethics/:proposalId — one proposal's ethics record (owner or admin/coordinator)
router.get('/:proposalId', async (req, res, next) => {
  try {
    const proposalId = parseId(req, res, 'proposalId');
    if (proposalId === null) return;

    const [prop] = await db.query('SELECT instructor_id FROM research_proposals WHERE id = ? AND deleted_at IS NULL', [proposalId]);
    if (!prop.length) return res.status(404).json({ error: 'Proposal not found.' });

    const isOwner = prop[0].instructor_id === req.user.instructor_id;
    const isReviewer = ['admin', 'coordinator'].includes(req.user.role);
    if (!isOwner && !isReviewer) return res.status(403).json({ error: 'Access denied.' });

    const [rows] = await db.query('SELECT * FROM proposal_ethics_reviews WHERE proposal_id = ?', [proposalId]);
    res.json(rows[0] || { proposal_id: proposalId, status: 'not_submitted' });
  } catch (err) { next(err); }
});

// POST /api/ethics/:proposalId/submit — faculty submits/resubmits a protocol
router.post('/:proposalId/submit', requireRole('faculty', 'admin', 'coordinator'), auditLog('create', 'ethics_review'), async (req, res, next) => {
  try {
    const proposalId = parseId(req, res, 'proposalId');
    if (proposalId === null) return;

    const { protocol_number } = req.body;

    const [prop] = await db.query(
      `SELECT rp.title, rp.instructor_id, i.first_name, i.last_name
       FROM research_proposals rp JOIN faculty i ON rp.instructor_id = i.id
       WHERE rp.id = ? AND rp.deleted_at IS NULL`,
      [proposalId]
    );
    if (!prop.length) return res.status(404).json({ error: 'Proposal not found.' });

    if (req.user.role === 'faculty' && prop[0].instructor_id !== req.user.instructor_id)
      return res.status(403).json({ error: 'You can only submit an ethics protocol for your own proposal.' });

    const [existing] = await db.query('SELECT id FROM proposal_ethics_reviews WHERE proposal_id = ?', [proposalId]);

    await db.query(
      `INSERT INTO proposal_ethics_reviews (proposal_id, protocol_number, submission_date, status, created_at, updated_at)
       VALUES (?, ?, CURDATE(), 'pending', NOW(), NOW())
       ON DUPLICATE KEY UPDATE
         protocol_number = VALUES(protocol_number), submission_date = VALUES(submission_date),
         status = 'pending', decision_date = NULL, reviewer_id = NULL, updated_at = NOW()`,
      [proposalId, protocol_number || null]
    );

    res.locals.auditEntityId = proposalId;
    res.locals.auditNewValues = { protocol_number, status: 'pending' };

    const [reviewers] = await db.query(
      "SELECT id FROM users WHERE role IN ('admin','coordinator','director') AND is_active = 1 AND deleted_at IS NULL"
    );
    const truncTitle = prop[0].title.length > 50 ? prop[0].title.substring(0, 50) + '…' : prop[0].title;
    await NotificationService.notifyBulk(
      reviewers.map(r => r.id),
      {
        title: 'Ethics Review Submitted',
        message: `${prop[0].first_name} ${prop[0].last_name} submitted an ethics protocol for "${truncTitle}".`,
        icon: 'fa-shield-alt',
        link: `/research/${proposalId}`,
        category: 'proposal_updates',
      }
    );

    res.status(existing.length ? 200 : 201).json({ message: 'Ethics protocol submitted.' });
  } catch (err) { next(err); }
});

// PATCH /api/ethics/:proposalId/decision — admin/coordinator records a decision
router.patch('/:proposalId/decision', requireRole('admin', 'coordinator'), auditLog('update', 'ethics_review'), async (req, res, next) => {
  try {
    const proposalId = parseId(req, res, 'proposalId');
    if (proposalId === null) return;

    const { status, remarks } = req.body;
    if (!VALID_DECISIONS.includes(status))
      return res.status(400).json({ error: 'Invalid status.' });

    const [rows] = await db.query(
      `SELECT rp.title, i.user_id
       FROM proposal_ethics_reviews per
       JOIN research_proposals rp ON per.proposal_id = rp.id
       JOIN faculty i ON rp.instructor_id = i.id
       WHERE per.proposal_id = ?`,
      [proposalId]
    );
    if (!rows.length) return res.status(404).json({ error: 'No ethics protocol has been submitted for this proposal.' });

    await db.query(
      'UPDATE proposal_ethics_reviews SET status = ?, remarks = ?, reviewer_id = ?, decision_date = CURDATE(), updated_at = NOW() WHERE proposal_id = ?',
      [status, remarks || null, req.user.id, proposalId]
    );

    res.locals.auditNewValues = { status, remarks };

    const STATUS_LABELS = { approved: 'Approved', revision_required: 'Revision Required', rejected: 'Rejected' };
    await NotificationService.notify({
      userId: rows[0].user_id,
      title: 'Ethics Review Decision',
      message: `Your ethics protocol for "${rows[0].title}" was marked ${STATUS_LABELS[status]}.`,
      icon: 'fa-shield-alt',
      link: `/research/${proposalId}`,
      category: 'proposal_updates',
    });

    res.json({ message: 'Ethics decision recorded.' });
  } catch (err) { next(err); }
});

module.exports = router;
