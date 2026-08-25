const router  = require('express').Router();
const path    = require('path');
const fs      = require('fs');
const multer  = require('multer');
const xss     = require('xss');
const { v4: uuidv4 } = require('uuid');
const db      = require('../config/db');
const { verifyToken, requireRole } = require('../middleware/auth');
const { auditLog }   = require('../middleware/auditLog');
const { parseId }    = require('../utils/parseId');
const { validateMagicBytes } = require('../middleware/upload');
const { sendSuccess, sendError } = require('../utils/response');
const { logger } = require('../utils/logger');
const NotificationService = require('../services/notificationService');

// ── Multer setup for policy attachments ───────────────────────────────────────
// Own destination folder (not uploads/proposals) so fileAccess.js can apply the
// policy read rule to it rather than the proposal-ownership rule.
const policyUploadsDir = path.resolve(__dirname, '..', process.env.UPLOAD_PATH || 'uploads', 'policies');
if (!fs.existsSync(policyUploadsDir)) fs.mkdirSync(policyUploadsDir, { recursive: true });

const ALLOWED_POLICY_MIMES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, policyUploadsDir),
    filename: (_req, file, cb) => cb(null, `${uuidv4()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_POLICY_MIMES.includes(file.mimetype)) return cb(null, true);
    cb(new Error('Invalid file type. Allowed: PDF, Word.'), false);
  },
  limits: { fileSize: 10 * 1024 * 1024 }, // 10 MB
});

router.use(verifyToken);

const DOC_TYPES = ['policy', 'guideline', 'memorandum', 'circular', 'manual'];
const STATUSES  = ['draft', 'active', 'superseded', 'archived'];

// Who may see unpublished issuances and write to the register. Staff and
// director read the published set like everyone else, but only the office that
// issues policies maintains them.
const MANAGER_ROLES = ['admin', 'coordinator'];
const isManager = (role) => MANAGER_ROLES.includes(role);

// multer-parsed bodies bypass the global sanitizeInput middleware.
const xssOpts = { whiteList: {}, stripIgnoreTag: true, stripIgnoreTagBody: ['script'] };
const clean = (v) => (v === undefined || v === null || v === '' ? null : xss(String(v).trim(), xssOpts));

/** Discards an upload multer already wrote when validation fails afterwards. */
function discardUpload(file) {
  if (file) fs.unlink(file.path, () => {});
}

/** null unless the value is a real YYYY-MM-DD date. */
function cleanDate(v) {
  if (!v) return null;
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
}

const SELECT_COLUMNS = `p.id, p.policy_number, p.title, p.doc_type, p.description,
       p.issuing_office, p.effective_date, p.review_date, p.status, p.version,
       p.supersedes_id, p.file_name, p.file_path, p.file_size, p.file_type,
       p.created_at, p.updated_at`;

/* ─────────────────────────────────────────────
   GET /policies?q=&status=&doc_type=&page=&per_page=
   Everyone reads the register; only managers see anything not yet active.
   ───────────────────────────────────────────── */
router.get('/', async (req, res) => {
  try {
    const page    = Math.max(1, parseInt(req.query.page) || 1);
    const perPage = Math.min(parseInt(req.query.per_page) || 20, 100);
    const offset  = (page - 1) * perPage;

    let where = 'WHERE p.deleted_at IS NULL';
    const params = [];

    if (!isManager(req.user.role)) {
      // A draft is not an issuance yet, and an archived one has been withdrawn.
      where += " AND p.status IN ('active', 'superseded')";
    } else if (req.query.status && STATUSES.includes(req.query.status)) {
      where += ' AND p.status = ?';
      params.push(req.query.status);
    }

    if (req.query.doc_type && DOC_TYPES.includes(req.query.doc_type)) {
      where += ' AND p.doc_type = ?';
      params.push(req.query.doc_type);
    }

    if (req.query.q) {
      where += ' AND (p.title LIKE ? OR p.policy_number LIKE ? OR p.description LIKE ?)';
      const like = `%${req.query.q}%`;
      params.push(like, like, like);
    }

    const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total FROM policies p ${where}`, params);

    const [rows] = await db.query(
      `SELECT ${SELECT_COLUMNS}, prev.title AS supersedes_title
         FROM policies p
         LEFT JOIN policies prev ON prev.id = p.supersedes_id
         ${where}
        ORDER BY p.effective_date IS NULL, p.effective_date DESC, p.id DESC
        LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );

    return sendSuccess(res, { policies: rows }, {
      meta: { total, page, per_page: perPage, last_page: Math.ceil(total / perPage) },
    });
  } catch (err) {
    logger.error('GET /policies failed', { error: err.message });
    return sendError(res, 500, 'Failed to fetch policies');
  }
});

/* ─────────────────────────────────────────────
   GET /policies/:id
   ───────────────────────────────────────────── */
router.get('/:id', async (req, res) => {
  const id = parseId(req, res);
  if (id === null) return;

  try {
    const [[row]] = await db.query(
      `SELECT ${SELECT_COLUMNS}, prev.title AS supersedes_title
         FROM policies p
         LEFT JOIN policies prev ON prev.id = p.supersedes_id
        WHERE p.id = ? AND p.deleted_at IS NULL`,
      [id]
    );
    if (!row) return sendError(res, 404, 'Policy not found');
    if (!isManager(req.user.role) && !['active', 'superseded'].includes(row.status)) {
      return sendError(res, 404, 'Policy not found');
    }
    return sendSuccess(res, { policy: row });
  } catch (err) {
    logger.error('GET /policies/:id failed', { error: err.message });
    return sendError(res, 500, 'Failed to fetch policy');
  }
});

/* ─────────────────────────────────────────────
   POST /policies  [admin/coordinator]
   multipart/form-data; the attachment field is `document`.
   ───────────────────────────────────────────── */
router.post('/', requireRole(...MANAGER_ROLES), upload.single('document'),
  auditLog('create', 'policy'), async (req, res) => {
    const file = req.file;
    try {
      const title = clean(req.body.title);
      if (!title) { discardUpload(file); return sendError(res, 400, 'Title is required'); }

      const docType = DOC_TYPES.includes(req.body.doc_type) ? req.body.doc_type : 'policy';
      const status  = STATUSES.includes(req.body.status) ? req.body.status : 'draft';

      if (file && !validateMagicBytes(file.path, file.mimetype)) {
        logger.warn('Policy upload rejected — magic byte mismatch', { filename: file.originalname, mimetype: file.mimetype });
        discardUpload(file);
        return sendError(res, 400, 'File content does not match its type');
      }

      const supersedesId = parseInt(req.body.supersedes_id, 10);
      const supersedes = Number.isInteger(supersedesId) && supersedesId > 0 ? supersedesId : null;
      if (supersedes) {
        const [[prev]] = await db.query('SELECT id FROM policies WHERE id = ? AND deleted_at IS NULL', [supersedes]);
        if (!prev) { discardUpload(file); return sendError(res, 400, 'The policy being superseded does not exist'); }
      }

      const [result] = await db.query(
        `INSERT INTO policies
           (policy_number, title, doc_type, description, issuing_office,
            effective_date, review_date, status, supersedes_id, version,
            file_name, file_path, file_size, file_type, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          clean(req.body.policy_number), title, docType, clean(req.body.description),
          clean(req.body.issuing_office), cleanDate(req.body.effective_date),
          cleanDate(req.body.review_date), status, supersedes, clean(req.body.version),
          file ? file.originalname : null,
          file ? `uploads/policies/${file.filename}` : null,
          file ? file.size : null,
          file ? file.mimetype : null,
          req.user.id,
        ]
      );

      res.locals.auditEntityId  = result.insertId;
      res.locals.auditNewValues = { title, doc_type: docType, status };

      // Retiring the predecessor is part of publishing the replacement — doing
      // it here keeps the register from showing two active versions at once.
      if (supersedes && status === 'active') {
        await db.query("UPDATE policies SET status = 'superseded' WHERE id = ? AND status = 'active'", [supersedes]);
      }

      if (status === 'active') await announce(result.insertId, title, docType);

      return sendSuccess(res, { id: result.insertId }, { message: 'Policy created', status: 201 });
    } catch (err) {
      discardUpload(file);
      if (err.code === 'ER_DUP_ENTRY') return sendError(res, 409, 'That policy number is already in use');
      logger.error('POST /policies failed', { error: err.message });
      return sendError(res, 500, 'Failed to create policy');
    }
  });

/* ─────────────────────────────────────────────
   PUT /policies/:id  [admin/coordinator]
   Fields left out of the body keep their current value. Sending a new
   `document` replaces the attachment and deletes the old file.
   ───────────────────────────────────────────── */
router.put('/:id', requireRole(...MANAGER_ROLES), upload.single('document'),
  auditLog('update', 'policy'), async (req, res) => {
    const file = req.file;
    const id = parseId(req, res);
    if (id === null) { discardUpload(file); return; }

    try {
      const [[current]] = await db.query('SELECT * FROM policies WHERE id = ? AND deleted_at IS NULL', [id]);
      if (!current) { discardUpload(file); return sendError(res, 404, 'Policy not found'); }

      if (file && !validateMagicBytes(file.path, file.mimetype)) {
        discardUpload(file);
        return sendError(res, 400, 'File content does not match its type');
      }

      const title = req.body.title !== undefined ? clean(req.body.title) : current.title;
      if (!title) { discardUpload(file); return sendError(res, 400, 'Title is required'); }

      const status  = STATUSES.includes(req.body.status) ? req.body.status : current.status;
      const docType = DOC_TYPES.includes(req.body.doc_type) ? req.body.doc_type : current.doc_type;

      // COALESCE-style: only overwrite a column the request actually carried.
      const pick = (key, transform = clean) =>
        (req.body[key] !== undefined ? transform(req.body[key]) : current[key]);

      await db.query(
        `UPDATE policies
            SET policy_number = ?, title = ?, doc_type = ?, description = ?,
                issuing_office = ?, effective_date = ?, review_date = ?,
                status = ?, version = ?
                ${file ? ', file_name = ?, file_path = ?, file_size = ?, file_type = ?' : ''}
          WHERE id = ?`,
        [
          pick('policy_number'), title, docType, pick('description'),
          pick('issuing_office'), pick('effective_date', cleanDate),
          pick('review_date', cleanDate), status, pick('version'),
          ...(file ? [file.originalname, `uploads/policies/${file.filename}`, file.size, file.mimetype] : []),
          id,
        ]
      );

      res.locals.auditOldValues = { title: current.title, status: current.status, doc_type: current.doc_type };
      res.locals.auditNewValues = { title, status, doc_type: docType };

      if (file && current.file_path) {
        fs.unlink(path.resolve(__dirname, '..', current.file_path), () => {});
      }

      // Publishing is the moment the issuance becomes real, so the announcement
      // fires on that transition rather than on every save.
      if (status === 'active' && current.status !== 'active') {
        if (current.supersedes_id) {
          await db.query("UPDATE policies SET status = 'superseded' WHERE id = ? AND status = 'active'", [current.supersedes_id]);
        }
        await announce(id, title, docType);
      }

      return sendSuccess(res, {}, { message: 'Policy updated' });
    } catch (err) {
      discardUpload(file);
      if (err.code === 'ER_DUP_ENTRY') return sendError(res, 409, 'That policy number is already in use');
      logger.error('PUT /policies/:id failed', { error: err.message });
      return sendError(res, 500, 'Failed to update policy');
    }
  });

/* ─────────────────────────────────────────────
   DELETE /policies/:id  [admin]
   Soft delete. A withdrawn issuance still has to be produceable for audit, and
   anything that superseded it points back at this row, so the file stays.
   ───────────────────────────────────────────── */
router.delete('/:id', requireRole('admin'), auditLog('delete', 'policy'), async (req, res) => {
  const id = parseId(req, res);
  if (id === null) return;

  try {
    const [result] = await db.query(
      'UPDATE policies SET deleted_at = NOW() WHERE id = ? AND deleted_at IS NULL', [id]
    );
    if (result.affectedRows === 0) return sendError(res, 404, 'Policy not found');
    return sendSuccess(res, {}, { message: 'Policy deleted' });
  } catch (err) {
    logger.error('DELETE /policies/:id failed', { error: err.message });
    return sendError(res, 500, 'Failed to delete policy');
  }
});

const TYPE_LABELS = {
  policy: 'Policy', guideline: 'Guideline', memorandum: 'Memorandum',
  circular: 'Circular', manual: 'Manual',
};

/** Tells every active user that a new issuance is in force. */
async function announce(policyId, title, docType) {
  try {
    const [users] = await db.query('SELECT id FROM users WHERE is_active = 1 AND deleted_at IS NULL');
    const truncTitle = title.length > 60 ? `${title.substring(0, 60)}…` : title;
    await NotificationService.notifyBulk(users.map(u => u.id), {
      title: `New ${TYPE_LABELS[docType] || 'Policy'} Issued`,
      message: `"${truncTitle}" is now in effect.`,
      icon: 'fa-gavel',
      link: `/policies?highlight=${policyId}`,
      category: 'announcements',
    });
  } catch (err) {
    // A failed announcement must not undo a published policy.
    logger.error('Policy announcement failed', { policyId, error: err.message });
  }
}

module.exports = router;
