const router = require('express').Router();
const path   = require('path');
const fs     = require('fs');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const db = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { isScoped, scopedInstructorId } = require('../utils/scope');
const { auditLog } = require('../middleware/auditLog');
const { parseId } = require('../utils/parseId');
const { requireRole } = require('../middleware/roles');
const { validateMagicBytes } = require('../middleware/upload');
const { logger } = require('../utils/logger');

router.use(verifyToken);

const VALID_TYPES = ['conference_presentation', 'patent', 'citation', 'media_coverage'];

// The reach of a presentation. Only meaningful on a conference_presentation
// row; the other three types leave it null.
const PRESENTATION_TYPES = ['regional', 'national', 'international'];

// The four documents a presented paper carries. Ordered as they are asked for
// on the form, which is also roughly the order they arrive in.
// 'combined' is the alternative to those four: one scanned packet holding all
// of them, for filers who never split it apart. It is a slot like any other —
// the unique key on (record_id, doc_type) keeps it to one file per record.
const PRESENTATION_DOC_TYPES = ['abstract', 'acceptance', 'travel_authority', 'certificate', 'combined'];

const COMBINED_DOC_TYPE = 'combined';

// A single-file packet is four documents in one, so it gets more room.
const MAX_DOC_BYTES      = 10 * 1024 * 1024;
const MAX_COMBINED_BYTES = 25 * 1024 * 1024;

// -- Multer setup for presentation documents ---------------------------------
// Own destination folder (not uploads/proposals) so fileAccess.js can apply the
// presentation read rule to it rather than the proposal-ownership rule.
const presentationUploadsDir = path.resolve(__dirname, '..', process.env.UPLOAD_PATH || 'uploads', 'presentations');
if (!fs.existsSync(presentationUploadsDir)) fs.mkdirSync(presentationUploadsDir, { recursive: true });

// PDF only. These are documents of record — an abstract or a certificate is
// filed to be read years later and printed as-is, which an editable Word file
// does not promise.
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, presentationUploadsDir),
    filename: (_req, file, cb) => cb(null, `${uuidv4()}${path.extname(file.originalname).toLowerCase()}`),
  }),
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'application/pdf') return cb(null, true);
    cb(new Error('Invalid file type. Documents must be PDF.'), false);
  },
  // The ceiling is the combined packet's; the per-slot 10 MB rule is enforced
  // below, once multer has told us which field a file arrived on.
  limits: { fileSize: MAX_COMBINED_BYTES },
});

/** Every slot the document form may send, one file each. */
const uploadDocuments = upload.fields(PRESENTATION_DOC_TYPES.map(name => ({ name, maxCount: 1 })));

/** Flattens multer's { abstract: [file], ... } into [[docType, file], ...]. */
function pickUploaded(files) {
  return PRESENTATION_DOC_TYPES
    .map(t => [t, files && files[t] && files[t][0]])
    .filter(([, file]) => !!file);
}

/** Discards uploads multer already wrote when validation fails afterwards. */
function discardUploads(files) {
  for (const [, file] of pickUploaded(files)) fs.unlink(file.path, () => {});
}

/** Removes a stored file, by the "uploads/presentations/<uuid>.pdf" path kept in the row. */
function unlinkStored(storedPath) {
  if (!storedPath) return;
  fs.unlink(path.resolve(__dirname, '..', storedPath), () => {});
}

/**
 * The write rule shared by every mutating handler: the faculty member who owns
 * the record, or a manager. Returns the record, or null once it has answered
 * the request itself.
 */
async function loadRecordForWrite(req, res, recordId, { includeDeleted = false } = {}) {
  const [rec] = await db.query(
    `SELECT id, instructor_id, type, title FROM dissemination_records
      WHERE id = ?${includeDeleted ? '' : ' AND deleted_at IS NULL'}`,
    [recordId]
  );
  if (!rec.length) {
    res.status(404).json({ error: 'Dissemination record not found.' });
    return null;
  }
  const isOwner = rec[0].instructor_id === req.user.instructor_id;
  const isReviewer = ['admin', 'coordinator'].includes(req.user.role);
  if (!isOwner && !isReviewer) {
    res.status(403).json({ error: 'You can only modify your own dissemination records.' });
    return null;
  }
  return rec[0];
}

/**
 * Hangs each record's uploaded documents off it as `documents`. One extra query
 * for the whole page rather than one per row.
 */
async function attachDocuments(rows) {
  const ids = rows.map(r => r.id);
  if (!ids.length) return rows;

  const [docs] = await db.query(
    `SELECT id, record_id, doc_type, file_name, file_path, file_size, file_type, created_at
       FROM presentation_documents
      WHERE record_id IN (?)`,
    [ids]
  );

  const byRecord = new Map(ids.map(id => [id, []]));
  for (const d of docs) {
    const list = byRecord.get(d.record_id);
    if (list) list.push(d);
  }
  // Present them in form order, not insertion order, so the UI can render the
  // four slots straight from the list.
  for (const list of byRecord.values()) {
    list.sort((a, b) => PRESENTATION_DOC_TYPES.indexOf(a.doc_type) - PRESENTATION_DOC_TYPES.indexOf(b.doc_type));
  }
  return rows.map(r => ({ ...r, documents: byRecord.get(r.id) || [] }));
}

// GET /api/dissemination — list (scoped by role)
router.get('/', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const perPage = Math.min(parseInt(req.query.per_page) || 20, 100);
    const offset = (page - 1) * perPage;
    const proposal_id = req.query.proposal_id || null;
    const type = req.query.type || null;
    // Presentations have their own screen, so the general dissemination list
    // asks for everything except them.
    const exclude_type = req.query.exclude_type || null;
    const search = req.query.search || null;

    let where = 'WHERE d.deleted_at IS NULL';
    const params = [];

    if (isScoped(req.user)) {
      where += ' AND d.instructor_id = ?';
      params.push(scopedInstructorId(req.user));
    }
    if (proposal_id) {
      where += ' AND d.proposal_id = ?';
      params.push(proposal_id);
    }
    if (type && VALID_TYPES.includes(type)) {
      where += ' AND d.type = ?';
      params.push(type);
    }
    if (exclude_type && VALID_TYPES.includes(exclude_type)) {
      where += ' AND d.type <> ?';
      params.push(exclude_type);
    }
    if (search) {
      where += ' AND d.title LIKE ?';
      params.push(`%${search}%`);
    }

    const [[{ total }]] = await db.query(
      `SELECT COUNT(*) AS total FROM dissemination_records d ${where}`,
      params
    );

    const [rows] = await db.query(
      `SELECT d.*, i.first_name, i.last_name
       FROM dissemination_records d
       JOIN faculty i ON d.instructor_id = i.id
       ${where}
       ORDER BY d.event_date DESC, d.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );

    res.json({
      data: await attachDocuments(rows),
      meta: { total, page, per_page: perPage, last_page: Math.ceil(total / perPage) },
    });
  } catch (err) { next(err); }
});

// POST /api/dissemination — create
router.post('/', requireRole('faculty', 'admin', 'coordinator'), auditLog('create', 'dissemination_record'), async (req, res, next) => {
  try {
    const { proposal_id, publication_id, type, title, venue_or_outlet, organizer, presentation_type, event_date, url, description } = req.body;

    if (!title || !title.trim())
      return res.status(400).json({ error: 'Title is required.' });

    if (!VALID_TYPES.includes(type))
      return res.status(400).json({ error: 'Invalid type.' });

    // Reach is required of a presentation and meaningless on anything else.
    const isPresentation = type === 'conference_presentation';
    if (isPresentation && !PRESENTATION_TYPES.includes(presentation_type))
      return res.status(400).json({ error: 'Select a presentation type: Regional, National or International.' });

    const [result] = await db.query(
      `INSERT INTO dissemination_records
         (proposal_id, publication_id, instructor_id, type, presentation_type, title, venue_or_outlet, organizer, event_date, url, description, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
      [
        proposal_id || null, publication_id || null, req.user.instructor_id, type,
        isPresentation ? presentation_type : null,
        title.trim(), venue_or_outlet || null,
        isPresentation ? (organizer || null) : null,
        event_date || null, url || null, description || null,
      ]
    );

    res.locals.auditEntityId = result.insertId;
    res.locals.auditNewValues = { type, title };
    res.status(201).json({ message: 'Dissemination record created.', id: result.insertId });
  } catch (err) { next(err); }
});

// PATCH /api/dissemination/:id — update
router.patch('/:id', requireRole('faculty', 'admin', 'coordinator'), auditLog('update', 'dissemination_record'), async (req, res, next) => {
  try {
    const recordId = parseId(req, res);
    if (recordId === null) return;

    const { proposal_id, publication_id, type, title, venue_or_outlet, organizer, presentation_type, event_date, url, description } = req.body;

    const record = await loadRecordForWrite(req, res, recordId);
    if (!record) return;

    if (title !== undefined && !title.trim())
      return res.status(400).json({ error: 'Title cannot be empty.' });

    if (type !== undefined && !VALID_TYPES.includes(type))
      return res.status(400).json({ error: 'Invalid type.' });

    // The row is a presentation after this write if the request says so, or if
    // it already was and the request is not retyping it.
    const isPresentation = (type !== undefined ? type : record.type) === 'conference_presentation';
    if (presentation_type !== undefined && isPresentation && !PRESENTATION_TYPES.includes(presentation_type))
      return res.status(400).json({ error: 'Select a presentation type: Regional, National or International.' });

    const updates = ['updated_at = NOW()'];
    const params = [];

    if (proposal_id !== undefined)     { updates.push('proposal_id = ?');     params.push(proposal_id); }
    if (publication_id !== undefined)  { updates.push('publication_id = ?');  params.push(publication_id); }
    if (type !== undefined)            { updates.push('type = ?');            params.push(type); }
    if (title !== undefined)           { updates.push('title = ?');           params.push(title.trim()); }
    if (venue_or_outlet !== undefined) { updates.push('venue_or_outlet = ?'); params.push(venue_or_outlet); }
    if (event_date !== undefined)      { updates.push('event_date = ?');      params.push(event_date); }
    if (url !== undefined)             { updates.push('url = ?');             params.push(url); }
    if (description !== undefined)     { updates.push('description = ?');     params.push(description); }

    // Retyping a presentation into a patent clears the two presentation-only
    // columns rather than leaving them to describe a row they no longer fit.
    if (!isPresentation) {
      updates.push('presentation_type = NULL', 'organizer = NULL');
    } else {
      if (presentation_type !== undefined) { updates.push('presentation_type = ?'); params.push(presentation_type); }
      if (organizer !== undefined)         { updates.push('organizer = ?');         params.push(organizer || null); }
    }

    params.push(recordId);
    await db.query(`UPDATE dissemination_records SET ${updates.join(', ')} WHERE id = ?`, params);

    res.locals.auditNewValues = req.body;
    res.json({ message: 'Dissemination record updated.' });
  } catch (err) { next(err); }
});

// DELETE /api/dissemination/:id — soft delete
router.delete('/:id', requireRole('faculty', 'admin', 'coordinator'), auditLog('delete', 'dissemination_record'), async (req, res, next) => {
  try {
    const recordId = parseId(req, res);
    if (recordId === null) return;

    const record = await loadRecordForWrite(req, res, recordId, { includeDeleted: true });
    if (!record) return;

    await db.query('UPDATE dissemination_records SET deleted_at = NOW(), updated_at = NOW() WHERE id = ?', [recordId]);
    res.json({ message: 'Dissemination record deleted.' });
  } catch (err) { next(err); }
});

/* ---------------------------------------------
   POST /api/dissemination/:id/documents
   multipart/form-data. One optional file per named slot: `abstract`,
   `acceptance`, `travel_authority`, `certificate`. Uploading a slot that is
   already filled replaces what is there — a presentation has one abstract,
   not a pile of revisions.
   --------------------------------------------- */
router.post('/:id/documents', requireRole('faculty', 'admin', 'coordinator'), uploadDocuments,
  auditLog('update', 'dissemination_record'), async (req, res, next) => {
    try {
      const recordId = parseId(req, res);
      if (recordId === null) { discardUploads(req.files); return; }

      const record = await loadRecordForWrite(req, res, recordId);
      if (!record) { discardUploads(req.files); return; }

      if (record.type !== 'conference_presentation') {
        discardUploads(req.files);
        return res.status(400).json({ error: 'Documents can only be attached to a conference presentation.' });
      }

      const uploaded = pickUploaded(req.files);
      if (!uploaded.length)
        return res.status(400).json({ error: 'No documents were uploaded.' });

      for (const [docType, file] of uploaded) {
        const max = docType === COMBINED_DOC_TYPE ? MAX_COMBINED_BYTES : MAX_DOC_BYTES;
        if (file.size > max) {
          discardUploads(req.files);
          return res.status(400).json({
            error: `The ${docType.replace('_', ' ')} file exceeds ${Math.round(max / (1024 * 1024))} MB.`,
          });
        }
      }

      // A declared PDF that does not start with %PDF is refused before anything
      // reaches the database — the same check the proposal and policy uploads make.
      for (const [docType, file] of uploaded) {
        if (!validateMagicBytes(file.path, file.mimetype)) {
          logger.warn('Presentation document rejected — magic byte mismatch', {
            filename: file.originalname, mimetype: file.mimetype, docType,
          });
          discardUploads(req.files);
          return res.status(400).json({ error: `The ${docType.replace('_', ' ')} file is not a valid PDF.` });
        }
      }

      const saved = [];
      for (const [docType, file] of uploaded) {
        const [[existing]] = await db.query(
          'SELECT id, file_path FROM presentation_documents WHERE record_id = ? AND doc_type = ?',
          [recordId, docType]
        );
        if (existing) {
          await db.query('DELETE FROM presentation_documents WHERE id = ?', [existing.id]);
          unlinkStored(existing.file_path);
        }

        const [result] = await db.query(
          `INSERT INTO presentation_documents
             (record_id, doc_type, file_name, file_path, file_size, file_type, uploaded_by)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [recordId, docType, file.originalname, `uploads/presentations/${file.filename}`,
           file.size, file.mimetype, req.user.id]
        );
        saved.push({ id: result.insertId, doc_type: docType, file_name: file.originalname });
      }

      res.locals.auditEntityId  = recordId;
      res.locals.auditNewValues = { documents: saved.map(d => d.doc_type) };
      res.status(201).json({ message: 'Documents uploaded.', documents: saved });
    } catch (err) {
      discardUploads(req.files);
      next(err);
    }
  });

// DELETE /api/dissemination/:id/documents/:docId — remove one attached document
router.delete('/:id/documents/:docId', requireRole('faculty', 'admin', 'coordinator'),
  auditLog('update', 'dissemination_record'), async (req, res, next) => {
    try {
      const recordId = parseId(req, res);
      if (recordId === null) return;

      const docId = parseInt(req.params.docId, 10);
      if (!Number.isInteger(docId) || docId <= 0)
        return res.status(400).json({ error: 'Invalid document id.' });

      const record = await loadRecordForWrite(req, res, recordId);
      if (!record) return;

      const [[doc]] = await db.query(
        'SELECT id, doc_type, file_path FROM presentation_documents WHERE id = ? AND record_id = ?',
        [docId, recordId]
      );
      if (!doc) return res.status(404).json({ error: 'Document not found.' });

      await db.query('DELETE FROM presentation_documents WHERE id = ?', [docId]);
      unlinkStored(doc.file_path);

      res.locals.auditEntityId  = recordId;
      res.locals.auditNewValues = { removed_document: doc.doc_type };
      res.json({ message: 'Document removed.' });
    } catch (err) { next(err); }
  });

module.exports = router;
