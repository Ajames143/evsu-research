const router = require('express').Router();
const xss    = require('xss');
const fs     = require('fs');
const db     = require('../config/db');
const upload = require('../middleware/upload');
const { validateMagicBytes } = require('../middleware/upload');
const { verifyToken } = require('../middleware/auth');
const { isScoped, scopedInstructorId } = require('../utils/scope');
const { requireRole }  = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { logger } = require('../utils/logger');
const { strictLimiter } = require('../middleware/rateLimiter');
const { parseId } = require('../utils/parseId');
const { findClosedWindow } = require('../utils/callWindow');
const EmailService = require('../services/emailService');
const NotificationService = require('../services/notificationService');
const { SUBMISSION_TYPES, STAGE_STATUS, resolveTarget, canTransition, SDG_NUMBERS } = require('../constants/workflow');

router.use(verifyToken);

// Email admins/coordinators when a proposal is (re)submitted for review.
// In-app notification is handled separately via NotificationService so it
// respects each recipient's notification preferences.
async function emailManagersOfSubmission(proposalId, instructorId) {
  try {
    const [managers] = await db.query(
      `SELECT u.email, i.first_name, i.last_name
         FROM users u
         LEFT JOIN faculty i ON i.user_id = u.id
        WHERE u.role IN ('admin','coordinator') AND u.is_active = 1`
    );
    const [prop] = await db.query('SELECT title FROM research_proposals WHERE id = ?', [proposalId]);
    const [instrUser] = await db.query(
      `SELECT CONCAT(i.first_name,' ',i.last_name) AS full_name FROM faculty i WHERE i.id = ?`,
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

// Checks the "Submit" gate: Record Profile, Quarter, Author, Title,
// Proposal/Complete Paper file — plus, for proposals specifically, the
// Research Hearing fields from the EVSU R&D Proposal Submission form
// (Presenter, Campus, College, Endorsement PDF). Must run inside the
// caller's transaction so a failed submit can be rolled back without
// persisting a half-valid record. Returns an array of missing requirement
// keys (empty = ready to submit).
async function findMissingForSubmission(conn, proposalId) {
  const [[row]] = await conn.query(
    `SELECT rp.title, rp.submission_type, rp.cycle_year, rp.quarter,
            rp.presenter_name, rp.presenter_campus, rp.presenter_college,
            i.first_name, i.last_name, i.department_id
       FROM research_proposals rp
       JOIN faculty i ON i.id = rp.instructor_id
      WHERE rp.id = ?`,
    [proposalId]
  );
  if (!row) return ['record'];

  const missing = [];
  if (!row.first_name || !row.last_name || !row.department_id) missing.push('profile');
  if (!row.cycle_year || !row.quarter) missing.push('quarter');
  if (!row.title?.trim()) missing.push('title');

  const [[{ leadCount }]] = await conn.query(
    `SELECT COUNT(*) AS leadCount FROM submission_authors WHERE proposal_id = ? AND author_role = 'lead'`,
    [proposalId]
  );
  if (!leadCount) missing.push('author');

  const [[{ docCount }]] = await conn.query(
    `SELECT COUNT(*) AS docCount FROM proposal_documents WHERE proposal_id = ? AND doc_type = ?`,
    [proposalId, row.submission_type]
  );
  if (!docCount) missing.push('documents');

  if (row.submission_type === 'proposal') {
    if (!row.presenter_name?.trim())    missing.push('presenter_name');
    if (!row.presenter_campus?.trim())  missing.push('presenter_campus');
    if (!row.presenter_college?.trim()) missing.push('presenter_college');

    const [[{ endorsementCount }]] = await conn.query(
      `SELECT COUNT(*) AS endorsementCount FROM proposal_documents WHERE proposal_id = ? AND doc_type = 'endorsement'`,
      [proposalId]
    );
    if (!endorsementCount) missing.push('endorsement');
  }

  return missing;
}

// Replaces a proposal's SDG tags with exactly the given set. Silently drops
// out-of-range numbers rather than erroring, since SDGs are optional.
//
// Accepts either the legacy flat form ([1, 4, 13]) or the drill-down the form
// actually collects ([{ number, target_code, indicator_code }]), so older
// callers keep working.
async function setSdgs(conn, proposalId, rawSdgs) {
  let entries = [];
  try {
    const parsed = typeof rawSdgs === 'string' ? JSON.parse(rawSdgs) : rawSdgs;
    if (Array.isArray(parsed)) {
      entries = parsed
        .map(item => (typeof item === 'object' && item !== null)
          ? { number: Number(item.number), target: item.target_code || null, indicator: item.indicator_code || null }
          : { number: Number(item), target: null, indicator: null })
        .filter(e => SDG_NUMBERS.includes(e.number));
    }
  } catch { /* ignore malformed input, leave SDGs empty */ }

  await conn.query('DELETE FROM proposal_sdgs WHERE proposal_id = ?', [proposalId]);

  const seen = new Set();
  for (const e of entries) {
    if (seen.has(e.number)) continue;
    seen.add(e.number);
    await conn.query(
      'INSERT INTO proposal_sdgs (proposal_id, sdg_number, target_code, indicator_code) VALUES (?, ?, ?, ?)',
      [proposalId, e.number, e.target, e.indicator]
    );
  }
}

// Replaces a proposal's Presenter/Co-Author DOST Survey entries (Highest
// Qualifications, Area of Specialization/Discipline, Age, Sex, Estimated %
// of Time Spent in R&D) for the given role. In-House Review only — Proposal
// keeps its plain presenter_name/proponents fields. Delete+reinsert, same
// pattern as setSdgs, so add/remove on the client always lands as a clean
// replace rather than a diff.
async function setDostEntries(conn, proposalId, entryRole, rawEntries) {
  let entries = [];
  try {
    const parsed = typeof rawEntries === 'string' ? JSON.parse(rawEntries) : rawEntries;
    if (Array.isArray(parsed)) entries = parsed;
  } catch { /* ignore malformed input, leave entries empty */ }

  await conn.query('DELETE FROM proposal_dost_entries WHERE proposal_id = ? AND entry_role = ?', [proposalId, entryRole]);

  entries = entries.filter(e => e && (e.name || '').trim());
  let sortOrder = 0;
  for (const e of entries) {
    const age = parseInt(e.age, 10);
    const timeSpent = parseInt(String(e.timeSpent || '').replace('%', ''), 10);
    await conn.query(
      `INSERT INTO proposal_dost_entries
       (proposal_id, entry_role, sort_order, name, qualification, specialization, age, sex, time_spent_percent, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,NOW())`,
      [proposalId, entryRole, sortOrder++,
       e.name.trim(), e.qualification?.trim() || null, e.specialization?.trim() || null,
       Number.isFinite(age) ? age : null, e.sex?.trim() || null,
       Number.isFinite(timeSpent) ? timeSpent : null]
    );
  }
}

// Builds the author roster to insert for a new proposal. Ensures the owning
// instructor is present exactly once and that exactly one author is 'lead' —
// the owner by default, unless the client explicitly names a different lead.
function normalizeAuthors(rawAuthors, owner) {
  let authors = [];
  try {
    const parsed = typeof rawAuthors === 'string' ? JSON.parse(rawAuthors) : rawAuthors;
    if (Array.isArray(parsed)) authors = parsed;
  } catch { /* ignore malformed input, fall back to owner-only */ }

  authors = authors
    .filter(a => a && (a.name?.trim() || a.instructor_id))
    .map(a => ({
      instructor_id: a.instructor_id || null,
      name: (a.name || '').trim(),
      email: a.email?.trim() || null,
      author_role: a.author_role === 'lead' ? 'lead' : 'co',
      affiliation: a.affiliation?.trim() || null,
      is_external: a.instructor_id ? 0 : 1,
    }));

  const ownerIndex = authors.findIndex(a => a.instructor_id === owner.instructor_id);
  if (ownerIndex === -1) {
    authors.unshift({
      instructor_id: owner.instructor_id, name: owner.name, email: owner.email,
      author_role: 'lead', affiliation: null, is_external: 0,
    });
  }

  const leads = authors.filter(a => a.author_role === 'lead');
  if (leads.length === 0) {
    (authors.find(a => a.instructor_id === owner.instructor_id) || authors[0]).author_role = 'lead';
  } else if (leads.length > 1) {
    leads.slice(1).forEach(a => { a.author_role = 'co'; });
  }

  return authors.map((a, sort_order) => ({ ...a, sort_order }));
}

async function insertAuthors(conn, proposalId, authors) {
  for (const a of authors) {
    await conn.query(
      `INSERT INTO submission_authors
       (proposal_id, instructor_id, name, email, author_role, affiliation, sort_order, is_external)
       VALUES (?,?,?,?,?,?,?,?)`,
      [proposalId, a.instructor_id, a.name, a.email, a.author_role, a.affiliation, a.sort_order, a.is_external]
    );
  }
}

// GET /api/proposals — paginated + filtered list
router.get('/', async (req, res, next) => {
  try {
    const page       = Math.max(1, parseInt(req.query.page) || 1);
    const perPage    = Math.min(parseInt(req.query.per_page) || 15, 100);
    const offset     = (page - 1) * perPage;
    const status          = req.query.status          || null;
    const stage           = req.query.stage           || null;
    const search          = req.query.search          || null;
    const department      = req.query.department      || null;
    const submissionType  = req.query.submission_type || null;
    const cycleYear       = req.query.cycle_year       || null;
    const quarter         = req.query.quarter          || null;

    let conditions = ['rp.deleted_at IS NULL'];
    const params   = [];

    if (isScoped(req.user)) {
      conditions.push('rp.instructor_id = ?');
      params.push(scopedInstructorId(req.user));
    }
    if (stage) {
      // Supports a single stage or a comma-separated list (e.g. the "All"
      // chip on the client, which now means "all stages with a visible
      // chip" rather than literally every stage in the table).
      const stages = stage.split(',').map(s => s.trim()).filter(Boolean);
      if (stages.length === 1) {
        conditions.push('rp.stage = ?');
        params.push(stages[0]);
      } else if (stages.length > 1) {
        conditions.push(`rp.stage IN (${stages.map(() => '?').join(',')})`);
        params.push(...stages);
      }
    } else if (status) {
      // "pending_review" maps to submitted — proposals waiting to be picked up for review
      const dbStatus = status === 'pending_review' ? 'submitted' : status;
      conditions.push('rp.status = ?');
      params.push(dbStatus);
    }
    if (submissionType) { conditions.push('rp.submission_type = ?'); params.push(submissionType); }
    if (cycleYear)       { conditions.push('rp.cycle_year = ?');      params.push(cycleYear); }
    if (quarter)         { conditions.push('rp.quarter = ?');         params.push(quarter); }
    if (search)     { conditions.push('rp.title LIKE ?'); params.push(`%${search}%`); }
    if (department) { conditions.push('d.name = ?');      params.push(department); }


    const where = 'WHERE ' + conditions.join(' AND ');
    const [[{ total }]] = await db.query(
      `SELECT COUNT(*) AS total FROM research_proposals rp
       JOIN faculty i ON rp.instructor_id = i.id
       JOIN departments d ON i.department_id  = d.id
       ${where}`, params
    );
    const [rows] = await db.query(
      `SELECT rp.id, rp.title, rp.submission_type, rp.cycle_year, rp.quarter,
              rp.status, rp.stage, rp.progress_percent, rp.budget,
              rp.submitted_at, rp.created_at,
              i.first_name, i.last_name, i.photo,
              d.name AS department
       FROM research_proposals rp
       JOIN faculty i ON rp.instructor_id = i.id
       JOIN departments d ON i.department_id  = d.id
       ${where} ORDER BY rp.created_at DESC LIMIT ? OFFSET ?`,
      [...params, perPage, offset]
    );

    // Status/stage counts for filter chips (unfiltered — scoped by role)
    const chipParams = [];
    let chipWhere = 'WHERE rp.deleted_at IS NULL';
    if (isScoped(req.user)) {
      chipWhere += ' AND rp.instructor_id = ?';
      chipParams.push(scopedInstructorId(req.user));
    }
    const [statusCounts] = await db.query(
      `SELECT rp.status, COUNT(*) AS cnt FROM research_proposals rp ${chipWhere} GROUP BY rp.status`,
      chipParams
    );
    const [stageCounts] = await db.query(
      `SELECT rp.stage, COUNT(*) AS cnt FROM research_proposals rp ${chipWhere} GROUP BY rp.stage`,
      chipParams
    );
    const [deptRows] = await db.query(
      'SELECT DISTINCT d.name FROM departments d JOIN faculty i ON i.department_id = d.id ORDER BY d.name'
    );

    res.json({
      data: rows,
      meta: { total, page, per_page: perPage, last_page: Math.ceil(total / perPage) },
      status_counts: statusCounts,
      stage_counts: stageCounts,
      departments: deptRows.map(r => r.name),
    });
  } catch (err) { next(err); }
});

// GET /api/proposals/meta/presenters — roster for the "Name of Presenter"
// dropdown. Must be declared before GET /:id so "meta" isn't captured as an id.
router.get('/meta/presenters', async (_req, res, next) => {
  try {
    const [rows] = await db.query('SELECT id, name FROM presenter_names ORDER BY name');
    res.json(rows);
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
       JOIN faculty i ON rp.instructor_id = i.id
       JOIN departments d ON i.department_id  = d.id
       LEFT JOIN users u ON u.id = i.user_id
       WHERE rp.id = ? AND rp.deleted_at IS NULL`, [id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Proposal not found.' });

    // Faculty can only view their own proposals or ones they're a listed author on
    if (req.user.role === 'faculty') {
      const isOwner = rows[0].instructor_id === req.user.instructor_id;
      if (!isOwner) {
        const [authorCheck] = await db.query(
          'SELECT id FROM submission_authors WHERE proposal_id = ? AND instructor_id = ?',
          [id, req.user.instructor_id]
        );
        if (authorCheck.length === 0) {
          return res.status(403).json({ error: 'Access denied.' });
        }
      }
    }

    const [docs]     = await db.query('SELECT * FROM proposal_documents WHERE proposal_id = ? ORDER BY created_at DESC', [id]);
    const [authors]  = await db.query('SELECT * FROM submission_authors WHERE proposal_id = ? ORDER BY sort_order', [id]);
    const [progress] = await db.query('SELECT * FROM progress_updates WHERE proposal_id = ? ORDER BY created_at DESC',   [id]);
    const [reviews]  = await db.query(
      `SELECT r.*, CONCAT(COALESCE(i.first_name,''), ' ', COALESCE(i.last_name,'')) AS reviewer_name
       FROM reviews r JOIN users u ON r.reviewer_id = u.id
       LEFT JOIN faculty i ON u.id = i.user_id
       WHERE r.proposal_id = ? ORDER BY r.created_at DESC`, [id]
    );
    const [sdgRows] = await db.query(
      'SELECT sdg_number, target_code, indicator_code FROM proposal_sdgs WHERE proposal_id = ? ORDER BY sdg_number', [id]
    );
    const [dostRows] = await db.query(
      'SELECT * FROM proposal_dost_entries WHERE proposal_id = ? ORDER BY entry_role, sort_order', [id]
    );
    const [indicators]    = await db.query('SELECT * FROM proposal_indicators WHERE proposal_id = ? AND deleted_at IS NULL', [id]);
    const [milestones]    = await db.query('SELECT * FROM proposal_milestones WHERE proposal_id = ? AND deleted_at IS NULL ORDER BY due_date', [id]);
    const [budgetLines]   = await db.query('SELECT * FROM proposal_budget_lines WHERE proposal_id = ? AND deleted_at IS NULL', [id]);
    const [expenditures]  = await db.query('SELECT * FROM proposal_expenditures WHERE proposal_id = ? AND deleted_at IS NULL', [id]);
    const [ethicsRows]    = await db.query('SELECT * FROM proposal_ethics_reviews WHERE proposal_id = ?', [id]);
    const [dissemination] = await db.query('SELECT * FROM dissemination_records WHERE proposal_id = ? AND deleted_at IS NULL', [id]);

    res.json({
      proposal: rows[0], documents: docs, authors, progress_updates: progress, reviews,
      sdgs: sdgRows.map(r => r.sdg_number),
      sdg_details: sdgRows,
      presenter_entries: dostRows.filter(r => r.entry_role === 'presenter'),
      co_author_entries: dostRows.filter(r => r.entry_role === 'co_author'),
      indicators, milestones, budget_lines: budgetLines, expenditures,
      ethics: ethicsRows[0] || { proposal_id: id, status: 'not_submitted' },
      dissemination,
    });
  } catch (err) { next(err); }
});

// POST /api/proposals — create with file upload. `documents` holds the
// proposal/complete-paper file(s); `endorsement` is a separate single-file
// field for the college dean/campus director endorsement PDF (proposals only).
router.post('/', requireRole('faculty'), strictLimiter,
  upload.fields([{ name: 'documents', maxCount: 5 }, { name: 'endorsement', maxCount: 1 }]),
  auditLog('create', 'proposal'), async (req, res, next) => {
  try {
    const { instructor_id } = req.user;
    if (!instructor_id) return res.status(403).json({ error: 'Instructor profile required.' });

    // ── Sanitize multipart text fields (bypass for global sanitizeInput middleware
    //    which does not run on multer-parsed bodies). Same xss() options as chat.js.
    const xssOpts = { whiteList: {}, stripIgnoreTag: true, stripIgnoreTagBody: ['script'] };
    const sanitize = (v) => (v ? xss(String(v), xssOpts) : v);

    const {
      abstract, objectives, methodology,
      expected_output, budget, funding_source,
      start_date, end_date, action: submitAction,
      authors: rawAuthors, sdgs: rawSdgs,
      presenter_entries: rawPresenterEntries, co_author_entries: rawCoAuthorEntries,
    } = req.body;

    // Sanitize every free-text field that arrives via multipart/form-data
    const title             = sanitize(req.body.title);
    const presenter_name    = sanitize(req.body.presenter_name);
    const presenter_campus  = sanitize(req.body.presenter_campus);
    const presenter_college = sanitize(req.body.presenter_college);
    const proponents        = sanitize(req.body.proponents);

    // Agenda classifications from the In-House Review form. These were
    // rendered as required-looking radio groups and then thrown away on
    // submit — no FormData entry, no column (audit finding A-10).
    const research_cluster        = sanitize(req.body.research_cluster);
    const priority_agenda         = sanitize(req.body.priority_agenda);
    const socioeconomic_objective = sanitize(req.body.socioeconomic_objective);

    // "Yes"/"No" from the radio groups -> 1/0, anything else -> NULL (not asked).
    const yesNo = (v) => (v === 'Yes' || v === true || v === '1' ? 1 : v === 'No' || v === false || v === '0' ? 0 : null);
    const is_ongoing_study   = yesNo(req.body.is_ongoing_study);
    const is_published_study = yesNo(req.body.is_published_study);

    const submissionType = SUBMISSION_TYPES.includes(req.body.submission_type) ? req.body.submission_type : 'proposal';
    const cycleYear = req.body.cycle_year ? parseInt(req.body.cycle_year, 10) : null;
    const quarterNum = req.body.quarter ? parseInt(req.body.quarter, 10) : null;
    if (quarterNum !== null && (quarterNum < 1 || quarterNum > 4))
      return res.status(400).json({ error: 'Quarter must be between 1 and 4.' });

    // Abstract/Objectives/Methodology were removed from the create form's UI
    // (the EVSU R&D Proposal / In-House Review Google Forms don't ask for
    // them) — they stay NOT NULL columns in the DB, so default to '' below
    // rather than requiring the client to send them.
    if (!title)
      return res.status(400).json({ error: 'Title is required.' });

    const documentFiles  = req.files?.documents || [];
    const endorsementFile = req.files?.endorsement?.[0] || null;
    const allFiles = endorsementFile ? [...documentFiles, endorsementFile] : documentFiles;

    // Validate file magic bytes (reject spoofed MIME types)
    for (const file of allFiles) {
      if (!validateMagicBytes(file.path, file.mimetype)) {
        // Remove the invalid file
        try { fs.unlinkSync(file.path); } catch { /* ignore */ }
        logger.warn('File upload rejected — magic byte mismatch', { filename: file.originalname, mimetype: file.mimetype });
        return res.status(400).json({ error: `File "${file.originalname}" has invalid content. Upload rejected.` });
      }
    }

    // Always insert as draft; the submit gate below decides whether to
    // advance it, so a failed submit can be rolled back without persisting
    // a half-valid submitted record.
    const conn = await db.getConnection();
    await conn.beginTransaction();
    try {
      const [pr] = await conn.query(
        `INSERT INTO research_proposals
         (instructor_id,submission_type,cycle_year,quarter,presenter_name,presenter_campus,presenter_college,proponents,
          title,abstract,objectives,methodology,expected_output,
          budget,funding_source,start_date,end_date,
          research_cluster,priority_agenda,socioeconomic_objective,
          is_ongoing_study,is_published_study,status,stage,created_at,updated_at)
         VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'draft','draft',NOW(),NOW())`,
        [instructor_id, submissionType, cycleYear, quarterNum,
         presenter_name?.trim() || null, presenter_campus?.trim() || null, presenter_college?.trim() || null, proponents?.trim() || null,
         title, abstract || '', objectives || '', methodology || '',
         expected_output||null, budget||0, funding_source||null,
         start_date||null, end_date||null,
         research_cluster?.trim() || null, priority_agenda?.trim() || null, socioeconomic_objective?.trim() || null,
         is_ongoing_study, is_published_study]
      );
      const proposalId = pr.insertId;

      const [[owner]] = await conn.query(
        `SELECT CONCAT(i.first_name,' ',i.last_name) AS name, u.email
           FROM faculty i LEFT JOIN users u ON u.id = i.user_id WHERE i.id = ?`,
        [instructor_id]
      );
      const authors = normalizeAuthors(rawAuthors, { instructor_id, name: owner?.name || '', email: owner?.email || null });
      await insertAuthors(conn, proposalId, authors);

      await setSdgs(conn, proposalId, rawSdgs);
      if (submissionType === 'complete_paper') {
        await setDostEntries(conn, proposalId, 'presenter', rawPresenterEntries);
        await setDostEntries(conn, proposalId, 'co_author', rawCoAuthorEntries);
      }

      for (const file of documentFiles) {
        await conn.query(
          'INSERT INTO proposal_documents(proposal_id,doc_type,file_name,file_path,file_size,file_type,created_at) VALUES(?,?,?,?,?,?,NOW())',
          [proposalId, submissionType, file.originalname, `uploads/proposals/${file.filename}`, file.size, file.mimetype]
        );
      }
      if (endorsementFile) {
        await conn.query(
          'INSERT INTO proposal_documents(proposal_id,doc_type,file_name,file_path,file_size,file_type,created_at) VALUES(?,?,?,?,?,?,NOW())',
          [proposalId, 'endorsement', endorsementFile.originalname, `uploads/proposals/${endorsementFile.filename}`, endorsementFile.size, endorsementFile.mimetype]
        );
      }

      let finalStatus = 'draft';
      if (submitAction === 'submit') {
        // The call window closes itself on the published deadline. Drafting is
        // still allowed afterwards — only handing the entry in is refused, so
        // work already in progress isn't destroyed by the cut-off.
        const closed = await findClosedWindow(cycleYear, quarterNum, submissionType, conn);
        if (closed) {
          await conn.rollback(); conn.release();
          return res.status(422).json({ error: closed.message });
        }

        const missing = await findMissingForSubmission(conn, proposalId);
        if (missing.length) {
          await conn.rollback(); conn.release();
          return res.status(422).json({ error: 'Proposal is not ready to submit.', missing });
        }
        await conn.query(
          `UPDATE research_proposals SET status='submitted', stage='submitted', stage_changed_at=NOW(), submitted_at=NOW(), updated_at=NOW() WHERE id=?`,
          [proposalId]
        );
        finalStatus = 'submitted';
      }

      await conn.commit(); conn.release();

      res.locals.auditEntityId = proposalId;
      res.locals.auditNewValues = { title, status: finalStatus, budget, submission_type: submissionType };

      // Notify admins/coordinators (in-app + email) when a proposal is submitted
      if (finalStatus === 'submitted') {
        await NotificationService.notifyReviewersNewSubmission(proposalId);
        await emailManagersOfSubmission(proposalId, instructor_id);
        // Live refresh signal for admin/coordinator/director monitoring dashboards
        NotificationService.emitToMonitors('proposal_updated', { id: proposalId, status: finalStatus, stage: finalStatus });
      }

      res.status(201).json({ message: finalStatus === 'submitted' ? 'Proposal submitted!' : 'Draft saved.', id: proposalId });
    } catch (e) { await conn.rollback(); conn.release(); throw e; }
  } catch (err) { next(err); }
});

// PUT /api/proposals/:id — update (with ownership verification)
// Staff and Director are oversight roles: they read proposals, they do not
// rewrite them. Without this guard they could edit any proposal at any stage,
// because the ownership checks below only run for role === 'faculty'.
router.put('/:id', requireRole('faculty', 'admin', 'coordinator'), auditLog('update', 'proposal'), async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;

    // Ownership + status check: faculty can only edit their own proposals,
    // and only while they're still editable (draft or sent back for revision).
    const [existing] = await db.query(
      'SELECT id, instructor_id, status FROM research_proposals WHERE id = ? AND deleted_at IS NULL',
      [id]
    );
    if (!existing.length) return res.status(404).json({ error: 'Proposal not found.' });

    if (req.user.role === 'faculty') {
      if (existing[0].instructor_id !== req.user.instructor_id)
        return res.status(403).json({ error: 'You can only edit your own proposals.' });

      const editableStatuses = ['draft', 'revision'];
      if (!editableStatuses.includes(existing[0].status))
        return res.status(409).json({ error: `Proposal cannot be edited while status is "${existing[0].status}".` });
    }

    const {
      title, abstract, objectives, methodology, expected_output, budget, funding_source, start_date, end_date,
      presenter_name, presenter_campus, presenter_college, proponents, sdgs: rawSdgs,
      presenter_entries: rawPresenterEntries, co_author_entries: rawCoAuthorEntries,
    } = req.body;

    // Title is the only field the create form guarantees. Abstract, objectives
    // and methodology were dropped from the EVSU forms and are stored as ''
    // on create, so requiring them here made every newly created proposal
    // un-editable until the user filled in fields nothing had asked for.
    if (!title?.trim())      return res.status(400).json({ error: 'Title is required.' });
    if (title.length > 500)  return res.status(400).json({ error: 'Title must be 500 characters or less.' });

    // Validate budget is a non-negative number
    const budgetNum = parseFloat(budget);
    if (budget !== undefined && budget !== '' && (isNaN(budgetNum) || budgetNum < 0))
      return res.status(400).json({ error: 'Budget must be a non-negative number.' });

    // Cycle/quarter are optional here — editing them doesn't require re-submission
    const cycleYear  = req.body.cycle_year !== undefined ? (req.body.cycle_year ? parseInt(req.body.cycle_year, 10) : null) : undefined;
    const quarterNum = req.body.quarter    !== undefined ? (req.body.quarter    ? parseInt(req.body.quarter, 10)    : null) : undefined;
    if (quarterNum != null && (quarterNum < 1 || quarterNum > 4))
      return res.status(400).json({ error: 'Quarter must be between 1 and 4.' });

    const setClauses = [
      'title=?','abstract=?','objectives=?','methodology=?','expected_output=?',
      'budget=?','funding_source=?','start_date=?','end_date=?','updated_at=NOW()',
    ];
    const setParams = [
      title.trim(), (abstract || '').trim(), (objectives || '').trim(), (methodology || '').trim(),
      expected_output?.trim() || null,
      isNaN(budgetNum) ? 0 : budgetNum, funding_source?.trim() || null,
      start_date || null, end_date || null,
    ];
    if (cycleYear !== undefined)  { setClauses.push('cycle_year=?'); setParams.push(cycleYear); }
    if (quarterNum !== undefined) { setClauses.push('quarter=?');    setParams.push(quarterNum); }
    if (presenter_name    !== undefined) { setClauses.push('presenter_name=?');    setParams.push(presenter_name?.trim() || null); }
    if (presenter_campus  !== undefined) { setClauses.push('presenter_campus=?');  setParams.push(presenter_campus?.trim() || null); }
    if (presenter_college !== undefined) { setClauses.push('presenter_college=?'); setParams.push(presenter_college?.trim() || null); }
    if (proponents        !== undefined) { setClauses.push('proponents=?');        setParams.push(proponents?.trim() || null); }
    if (req.body.research_cluster        !== undefined) { setClauses.push('research_cluster=?');        setParams.push(req.body.research_cluster?.trim() || null); }
    if (req.body.priority_agenda         !== undefined) { setClauses.push('priority_agenda=?');         setParams.push(req.body.priority_agenda?.trim() || null); }
    if (req.body.socioeconomic_objective !== undefined) { setClauses.push('socioeconomic_objective=?'); setParams.push(req.body.socioeconomic_objective?.trim() || null); }
    if (req.body.is_ongoing_study   !== undefined) { setClauses.push('is_ongoing_study=?');   setParams.push(req.body.is_ongoing_study === 'Yes' ? 1 : req.body.is_ongoing_study === 'No' ? 0 : null); }
    if (req.body.is_published_study !== undefined) { setClauses.push('is_published_study=?'); setParams.push(req.body.is_published_study === 'Yes' ? 1 : req.body.is_published_study === 'No' ? 0 : null); }

    const conn = await db.getConnection();
    await conn.beginTransaction();
    try {
      await conn.query(
        `UPDATE research_proposals SET ${setClauses.join(',')} WHERE id=? AND deleted_at IS NULL`,
        [...setParams, id]
      );
      if (rawSdgs !== undefined) await setSdgs(conn, id, rawSdgs);
      if (rawPresenterEntries !== undefined) await setDostEntries(conn, id, 'presenter', rawPresenterEntries);
      if (rawCoAuthorEntries  !== undefined) await setDostEntries(conn, id, 'co_author', rawCoAuthorEntries);
      await conn.commit();
    } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }

    res.locals.auditEntityId = id;
    res.locals.auditNewValues = {
      title: title.trim(), abstract: (abstract || '').trim(), objectives: (objectives || '').trim(),
      methodology: (methodology || '').trim(), expected_output: expected_output?.trim() || null,
      budget: isNaN(budgetNum) ? 0 : budgetNum, funding_source: funding_source?.trim() || null,
      start_date: start_date || null, end_date: end_date || null,
    };

    res.json({ message: 'Proposal updated.' });
  } catch (err) { next(err); }
});

// PATCH /api/proposals/:id/submit — instructor (re)submits a draft or
// revision-requested proposal for review. This is the only way a proposal
// moves out of 'draft'/'revision' back into the review queue.
router.patch('/:id/submit', requireRole('faculty'), auditLog('submit', 'proposal'), async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;

    const conn = await db.getConnection();
    await conn.beginTransaction();
    try {
      const [existing] = await conn.query(
        'SELECT id, instructor_id, status, cycle_year, quarter, submission_type FROM research_proposals WHERE id = ? AND deleted_at IS NULL',
        [id]
      );
      if (!existing.length) { await conn.rollback(); conn.release(); return res.status(404).json({ error: 'Proposal not found.' }); }
      if (existing[0].instructor_id !== req.user.instructor_id) {
        await conn.rollback(); conn.release();
        return res.status(403).json({ error: 'You can only submit your own proposals.' });
      }
      if (!['draft', 'revision'].includes(existing[0].status)) {
        await conn.rollback(); conn.release();
        return res.status(409).json({ error: `Proposal cannot be submitted while status is "${existing[0].status}".` });
      }

      // Same cut-off as POST /proposals — a draft started before the deadline
      // can't be handed in after it either.
      const closed = await findClosedWindow(
        existing[0].cycle_year, existing[0].quarter, existing[0].submission_type, conn
      );
      if (closed) {
        await conn.rollback(); conn.release();
        return res.status(422).json({ error: closed.message });
      }

      const missing = await findMissingForSubmission(conn, id);
      if (missing.length) {
        await conn.rollback(); conn.release();
        return res.status(422).json({ error: 'Proposal is not ready to submit.', missing });
      }

      await conn.query(
        `UPDATE research_proposals SET status='submitted', stage='submitted', stage_changed_at=NOW(), submitted_at=NOW(), updated_at=NOW()
         WHERE id=? AND deleted_at IS NULL`,
        [id]
      );
      await conn.commit(); conn.release();
    } catch (e) { await conn.rollback(); conn.release(); throw e; }

    res.locals.auditEntityId = id;
    res.locals.auditNewValues = { status: 'submitted' };

    await NotificationService.notifyReviewersNewSubmission(id);
    await emailManagersOfSubmission(id, req.user.instructor_id);
    // Same live-refresh signal POST /proposals sends, so monitoring dashboards
    // pick up re-submissions too.
    NotificationService.emitToMonitors('proposal_updated', { id, status: 'submitted', stage: 'submitted' });

    res.json({ message: 'Proposal submitted for review.' });
  } catch (err) { next(err); }
});

// PATCH /api/proposals/:id/status — advance a proposal's workflow stage (admin/coordinator).
// Every move is checked against the transition table in constants/workflow.js —
// e.g. 'completed' can only be reached from 'ongoing', and the review stage an
// action resolves to (Research Hearing vs In-House Review) depends on the
// proposal's submission_type.
router.patch('/:id/status', requireRole('admin', 'coordinator'), auditLog('status_change', 'proposal'), async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;
    const { action, comments } = req.body;

    const conn = await db.getConnection();
    await conn.beginTransaction();
    try {
      const [[proposal]] = await conn.query(
        'SELECT submission_type, stage FROM research_proposals WHERE id = ? AND deleted_at IS NULL',
        [id]
      );
      if (!proposal) { await conn.rollback(); conn.release(); return res.status(404).json({ error: 'Proposal not found.' }); }

      const targetStage = resolveTarget(action, proposal.submission_type);
      if (!targetStage) { await conn.rollback(); conn.release(); return res.status(400).json({ error: 'Invalid action.' }); }
      if (!canTransition(proposal.submission_type, proposal.stage, targetStage)) {
        await conn.rollback(); conn.release();
        return res.status(409).json({ error: `Cannot move from "${proposal.stage}" to "${targetStage}".` });
      }

      const newStatus  = STAGE_STATUS[targetStage];
      const approvedAt = action === 'approve' ? new Date() : null;
      const completedAt = action === 'completed' ? new Date() : null;

      if (['approve','revise','reject'].includes(action)) {
        await conn.query(
          'INSERT INTO reviews(proposal_id,reviewer_id,decision,stage,comments,created_at) VALUES(?,?,?,?,?,NOW())',
          [id, req.user.id, action, proposal.stage, comments || `${action} by coordinator`]
        );
      }
      await conn.query(
        `UPDATE research_proposals SET status=?, stage=?, stage_changed_at=NOW(),
         approved_at=CASE WHEN ? IS NOT NULL THEN ? ELSE approved_at END,
         completed_at=CASE WHEN ? IS NOT NULL THEN ? ELSE completed_at END,
         updated_at=NOW() WHERE id=? AND deleted_at IS NULL`,
        [newStatus, targetStage, approvedAt, approvedAt, completedAt, completedAt, id]
      );
      await conn.commit(); conn.release();

      res.locals.auditNewValues = { status: newStatus, stage: targetStage, action };

      // Live refresh signal for admin/coordinator/director monitoring dashboards
      NotificationService.emitToMonitors('proposal_updated', { id, status: newStatus, stage: targetStage });

      // In-app notification + email to the instructor
      const [pRows] = await db.query(
        `SELECT rp.title, i.user_id, u.email,
                CONCAT(i.first_name,' ',i.last_name) AS full_name
           FROM research_proposals rp
           JOIN faculty i ON rp.instructor_id = i.id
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
