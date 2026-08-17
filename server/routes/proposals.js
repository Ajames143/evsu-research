const router = require('express').Router();
const fs     = require('fs');
const db     = require('../config/db');
const upload = require('../middleware/upload');
const { validateMagicBytes } = require('../middleware/upload');
const { verifyToken } = require('../middleware/auth');
const { requireRole }  = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { logger } = require('../utils/logger');
const { strictLimiter } = require('../middleware/rateLimiter');
const { parseId } = require('../utils/parseId');
const EmailService = require('../services/emailService');
const NotificationService = require('../services/notificationService');

router.use(verifyToken);

// Email admins/coordinators when a proposal is (re)submitted for review.
// In-app notification is handled separately via NotificationService so it
// respects each recipient's notification preferences.
async function emailManagersOfSubmission(proposalId, instructorId) {
  try {
    const [managers] = await db.query(
      `SELECT u.email, i.first_name, i.last_name
         FROM users u
         LEFT JOIN instructors i ON i.user_id = u.id
        WHERE u.role IN ('admin','coordinator') AND u.is_active = 1`
    );
    const [prop] = await db.query('SELECT title FROM research_proposals WHERE id = ?', [proposalId]);
    const [instrUser] = await db.query(
      `SELECT CONCAT(i.first_name,' ',i.last_name) AS full_name FROM instructors i WHERE i.id = ?`,
      [instructorId]
    );
    const proposerName = instrUser[0]?.full_name || 'An instructor';
    for (const mgr of managers) {
      EmailService.newProposalSubmitted({
        toEmail: mgr.email,
        toName:  [mgr.first_name, mgr.last_name].filter(Boolean).join(' '),
        proposerName,
        proposalTitle: prop[0]?.title || 'Untitled',
        proposalId,
      }).catch(() => {});
    }
  } catch (_) { /* non-fatal */ }
}

// GET /api/proposals — paginated + filtered list
router.get('/', async (req, res, next) => {
  try {
    const { role, instructor_id } = req.user;
    const page       = Math.max(1, parseInt(req.query.page) || 1);
    const perPage    = Math.min(parseInt(req.query.per_page) || 15, 100);
    const offset     = (page - 1) * perPage;
    const status     = req.query.status     || null;
    const search     = req.query.search     || null;
    const department = req.query.department || null;

    let conditions = ['rp.deleted_at IS NULL'];
    const params   = [];

    if (role === 'instructor' && instructor_id) {
      conditions.push('rp.instructor_id = ?');
      params.push(instructor_id);
    }
    if (status) {
      // "pending_review" maps to submitted — proposals waiting to be picked up for review
      const dbStatus = status === 'pending_review' ? 'submitted' : status;
      conditions.push('rp.status = ?');
      params.push(dbStatus);
    }
    if (search)     { conditions.push('rp.title LIKE ?'); params.push(`%${search}%`); }
    if (department) { conditions.push('d.name = ?');      params.push(department); }


    const where = 'WHERE ' + conditions.join(' AND ');
    const [[{ total }]] = await db.query(
      `SELECT COUNT(*) AS total FROM research_proposals rp
       JOIN instructors i ON rp.instructor_id = i.id
       JOIN departments d ON i.department_id  = d.id
       ${where}`, params
    );
    const [rows] = await db.query(
      `SELECT rp.id, rp.title, rp.status, rp.progress_percent, rp.budget,
              rp.submitted_at, rp.created_at,
              i.first_name, i.last_name, i.photo,
              d.name AS department
       FROM research_proposals rp
       JOIN instructors i ON rp.instructor_id = i.id
       JOIN departments d ON i.department_id  = d.id
       ${where} ORDER BY rp.created_at DESC LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );

    // Status counts for filter chips (unfiltered — scoped by role)
    const chipParams = [];
    let chipWhere = 'WHERE rp.deleted_at IS NULL';
    if (role === 'instructor' && instructor_id) {
      chipWhere += ' AND rp.instructor_id = ?';
      chipParams.push(instructor_id);
    }
    const [statusCounts] = await db.query(
      `SELECT rp.status, COUNT(*) AS cnt FROM research_proposals rp ${chipWhere} GROUP BY rp.status`,
      chipParams
    );
    const [deptRows] = await db.query(
      'SELECT DISTINCT d.name FROM departments d JOIN instructors i ON i.department_id = d.id ORDER BY d.name'
    );

    res.json({
      data: rows,
      meta: { total, page, per_page: perPage, last_page: Math.ceil(total / perPage) },
      status_counts: statusCounts,
      departments: deptRows.map(r => r.name),
    });
  } catch (err) { next(err); }
});

// GET /api/proposals/:id
router.get('/:id', async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;
    const [rows] = await db.query(
      `SELECT rp.*, i.first_name, i.last_name, i.academic_rank AS rank, d.name AS department, u.email, u.id AS author_user_id
       FROM research_proposals rp
       JOIN instructors i ON rp.instructor_id = i.id
       JOIN departments d ON i.department_id  = d.id
       LEFT JOIN users u ON u.id = i.user_id
       WHERE rp.id = ? AND rp.deleted_at IS NULL`, [id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Proposal not found.' });

    // Instructors can only view their own proposals or ones they co-investigate
    if (req.user.role === 'instructor') {
      const isOwner = rows[0].instructor_id === req.user.instructor_id;
      if (!isOwner) {
        const [coInvCheck] = await db.query(
          'SELECT id FROM co_investigators WHERE proposal_id = ? AND instructor_id = ?',
          [id, req.user.instructor_id]
        );
        if (coInvCheck.length === 0) {
          return res.status(403).json({ error: 'Access denied.' });
        }
      }
    }

    const [docs]     = await db.query('SELECT * FROM proposal_documents WHERE proposal_id = ? ORDER BY created_at DESC', [id]);
    const [progress] = await db.query('SELECT * FROM progress_updates WHERE proposal_id = ? ORDER BY created_at DESC',   [id]);
    const [reviews]  = await db.query(
      `SELECT r.*, CONCAT(COALESCE(i.first_name,''), ' ', COALESCE(i.last_name,'')) AS reviewer_name
       FROM reviews r JOIN users u ON r.reviewer_id = u.id
       LEFT JOIN instructors i ON u.id = i.user_id
       WHERE r.proposal_id = ? ORDER BY r.created_at DESC`, [id]
    );

    res.json({ proposal: rows[0], documents: docs, progress_updates: progress, reviews });
  } catch (err) { next(err); }
});

// POST /api/proposals — create with file upload
router.post('/', requireRole('instructor'), strictLimiter, upload.array('documents', 5), auditLog('create', 'proposal'), async (req, res, next) => {
  try {
    const { instructor_id } = req.user;
    if (!instructor_id) return res.status(403).json({ error: 'Instructor profile required.' });

    const {
      title, abstract, objectives, methodology,
      expected_output, budget, funding_source,
      start_date, end_date, action: submitAction,
    } = req.body;

    if (!title || !abstract || !objectives || !methodology)
      return res.status(400).json({ error: 'Required fields: title, abstract, objectives, methodology.' });

    // Validate file magic bytes (reject spoofed MIME types)
    for (const file of (req.files || [])) {
      if (!validateMagicBytes(file.path, file.mimetype)) {
        // Remove the invalid file
        try { fs.unlinkSync(file.path); } catch { /* ignore */ }
        logger.warn('File upload rejected — magic byte mismatch', { filename: file.originalname, mimetype: file.mimetype });
        return res.status(400).json({ error: `File "${file.originalname}" has invalid content. Upload rejected.` });
      }
    }

    const status      = submitAction === 'submit' ? 'submitted' : 'draft';
    const submittedAt = status === 'submitted' ? new Date() : null;

    const conn = await db.getConnection();
    await conn.beginTransaction();
    try {
      const [pr] = await conn.query(
        `INSERT INTO research_proposals
         (instructor_id,title,abstract,objectives,methodology,expected_output,
          budget,funding_source,start_date,end_date,status,submitted_at,created_at,updated_at)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,NOW(),NOW())`,
        [instructor_id, title, abstract, objectives, methodology,
         expected_output||null, budget||0, funding_source||null,
         start_date||null, end_date||null, status, submittedAt]
      );
      const proposalId = pr.insertId;

      for (const file of (req.files || [])) {
        await conn.query(
          'INSERT INTO proposal_documents(proposal_id,file_name,file_path,file_size,file_type,created_at) VALUES(?,?,?,?,?,NOW())',
          [proposalId, file.originalname, `uploads/proposals/${file.filename}`, file.size, file.mimetype]
        );
      }

      await conn.commit(); conn.release();

      res.locals.auditEntityId = proposalId;
      res.locals.auditNewValues = { title, status, budget };

      // Notify admins/coordinators (in-app + email) when a proposal is submitted
      if (status === 'submitted') {
        await NotificationService.notifyReviewersNewSubmission(proposalId);
        await emailManagersOfSubmission(proposalId, instructor_id);
      }

      res.status(201).json({ message: status === 'submitted' ? 'Proposal submitted!' : 'Draft saved.', id: proposalId });
    } catch (e) { await conn.rollback(); conn.release(); throw e; }
  } catch (err) { next(err); }
});

// PUT /api/proposals/:id — update (with ownership verification)
router.put('/:id', auditLog('update', 'proposal'), async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;

    // Ownership + status check: instructors can only edit their own proposals,
    // and only while they're still editable (draft or sent back for revision).
    const [existing] = await db.query(
      'SELECT id, instructor_id, status FROM research_proposals WHERE id = ? AND deleted_at IS NULL',
      [id]
    );
    if (!existing.length) return res.status(404).json({ error: 'Proposal not found.' });

    if (req.user.role === 'instructor') {
      if (existing[0].instructor_id !== req.user.instructor_id)
        return res.status(403).json({ error: 'You can only edit your own proposals.' });

      const editableStatuses = ['draft', 'revision'];
      if (!editableStatuses.includes(existing[0].status))
        return res.status(409).json({ error: `Proposal cannot be edited while status is "${existing[0].status}".` });
    }

    const { title, abstract, objectives, methodology, expected_output, budget, funding_source, start_date, end_date } = req.body;

    // Input length validation
    if (!title?.trim())      return res.status(400).json({ error: 'Title is required.' });
    if (!abstract?.trim())   return res.status(400).json({ error: 'Abstract is required.' });
    if (!objectives?.trim()) return res.status(400).json({ error: 'Objectives are required.' });
    if (!methodology?.trim())return res.status(400).json({ error: 'Methodology is required.' });
    if (title.length > 500)  return res.status(400).json({ error: 'Title must be 500 characters or less.' });

    // Validate budget is a non-negative number
    const budgetNum = parseFloat(budget);
    if (budget !== undefined && budget !== '' && (isNaN(budgetNum) || budgetNum < 0))
      return res.status(400).json({ error: 'Budget must be a non-negative number.' });

    await db.query(
      `UPDATE research_proposals SET title=?,abstract=?,objectives=?,methodology=?,
       expected_output=?,budget=?,funding_source=?,start_date=?,end_date=?,updated_at=NOW()
       WHERE id=? AND deleted_at IS NULL`,
      [title.trim(), abstract.trim(), objectives.trim(), methodology.trim(),
       expected_output?.trim() || null,
       isNaN(budgetNum) ? 0 : budgetNum, funding_source?.trim() || null,
       start_date || null, end_date || null, id]
    );

    res.locals.auditEntityId = id;
    res.locals.auditNewValues = {
      title: title.trim(), abstract: abstract.trim(), objectives: objectives.trim(),
      methodology: methodology.trim(), expected_output: expected_output?.trim() || null,
      budget: isNaN(budgetNum) ? 0 : budgetNum, funding_source: funding_source?.trim() || null,
      start_date: start_date || null, end_date: end_date || null,
    };

    res.json({ message: 'Proposal updated.' });
  } catch (err) { next(err); }
});

// PATCH /api/proposals/:id/submit — instructor (re)submits a draft or
// revision-requested proposal for review. This is the only way a proposal
// moves out of 'draft'/'revision' back into the review queue.
router.patch('/:id/submit', requireRole('instructor'), auditLog('submit', 'proposal'), async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;

    const [existing] = await db.query(
      'SELECT id, instructor_id, status FROM research_proposals WHERE id = ? AND deleted_at IS NULL',
      [id]
    );
    if (!existing.length) return res.status(404).json({ error: 'Proposal not found.' });
    if (existing[0].instructor_id !== req.user.instructor_id)
      return res.status(403).json({ error: 'You can only submit your own proposals.' });
    if (!['draft', 'revision'].includes(existing[0].status))
      return res.status(409).json({ error: `Proposal cannot be submitted while status is "${existing[0].status}".` });

    await db.query(
      `UPDATE research_proposals SET status='submitted', submitted_at=NOW(), updated_at=NOW()
       WHERE id=? AND deleted_at IS NULL`,
      [id]
    );

    res.locals.auditEntityId = id;
    res.locals.auditNewValues = { status: 'submitted' };

    await NotificationService.notifyReviewersNewSubmission(id);
    await emailManagersOfSubmission(id, req.user.instructor_id);

    res.json({ message: 'Proposal submitted for review.' });
  } catch (err) { next(err); }
});

// PATCH /api/proposals/:id/status — update status (admin/coordinator)
router.patch('/:id/status', requireRole('admin', 'coordinator'), auditLog('status_change', 'proposal'), async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;
    const { action, comments } = req.body;
    const statusMap = { approve:'approved', revise:'revision', reject:'rejected', ongoing:'ongoing', completed:'completed' };
    if (!statusMap[action]) return res.status(400).json({ error: 'Invalid action.' });

    const newStatus  = statusMap[action];
    const approvedAt = action === 'approve' ? new Date() : null;
    const conn = await db.getConnection();
    await conn.beginTransaction();
    try {
      if (['approve','revise','reject'].includes(action)) {
        await conn.query(
          'INSERT INTO reviews(proposal_id,reviewer_id,decision,comments,created_at) VALUES(?,?,?,?,NOW())',
          [id, req.user.id, action, comments || `${action} by coordinator`]
        );
      }
      await conn.query(
        `UPDATE research_proposals SET status=?,
         approved_at=CASE WHEN ? IS NOT NULL THEN ? ELSE approved_at END,
         updated_at=NOW() WHERE id=? AND deleted_at IS NULL`,
        [newStatus, approvedAt, approvedAt, id]
      );
      await conn.commit(); conn.release();

      res.locals.auditNewValues = { status: newStatus, action };

      // In-app notification + email to the instructor
      const [pRows] = await db.query(
        `SELECT rp.title, i.user_id, u.email,
                CONCAT(i.first_name,' ',i.last_name) AS full_name
           FROM research_proposals rp
           JOIN instructors i ON rp.instructor_id = i.id
           JOIN users u ON i.user_id = u.id
          WHERE rp.id = ?`,
        [id]
      );
      if (pRows.length) {
        const p = pRows[0];
        // In-app notification (respects the instructor's notification prefs)
        await NotificationService.notifyProposalStatusChange(id, action);
        // Email notification (non-blocking)
        EmailService.proposalStatusChanged({
          toEmail: p.email,
          toName:  p.full_name,
          proposalTitle: p.title,
          proposalId: id,
          status: newStatus,
        }).catch(() => {});
      }
      res.json({ message: 'Status updated.' });
    } catch (e) { await conn.rollback(); conn.release(); throw e; }
  } catch (err) { next(err); }
});

// DELETE /api/proposals/:id — soft delete
router.delete('/:id', requireRole('admin', 'coordinator'), auditLog('delete', 'proposal'), async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;
    await db.query('UPDATE research_proposals SET deleted_at=NOW() WHERE id=?', [id]);
    res.json({ message: 'Proposal deleted.' });
  } catch (err) { next(err); }
});

module.exports = router;
