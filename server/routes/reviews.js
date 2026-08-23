const router = require('express').Router();
const db = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { requireRole } = require('../middleware/roles');
const { auditLog } = require('../middleware/auditLog');
const { parseId } = require('../utils/parseId');
const NotificationService = require('../services/notificationService');
const { STAGE_STATUS, resolveTarget, canTransition } = require('../constants/workflow');
const {
  reviewSettings, activeRubric, weightedTotal, bandedRecommendation,
  currentRound, panelSummary, eligibleReviewers,
} = require('../utils/reviewPanel');

// The blanket admin/coordinator gate this router used to carry is gone: an
// assigned reviewer may be a director or a mentor, and their authorization
// comes from owning the assignment, not from their role. Each endpoint states
// its own guard.
router.use(verifyToken);

const REVIEW_STAGES = ['research_hearing', 'in_house_review'];
const isChair = (user) => user?.role === 'admin' || user?.role === 'coordinator';
const chairOnly = requireRole('admin', 'coordinator');

/** The proposal, or null — with the fields every handler below needs. */
async function loadProposal(proposalId, conn = db) {
  const [[prop]] = await conn.query(
    `SELECT rp.id, rp.title, rp.submission_type, rp.stage, rp.instructor_id,
            f.user_id AS owner_user_id,
            CONCAT(f.first_name, ' ', f.last_name) AS owner_name,
            d.name AS department
       FROM research_proposals rp
       JOIN faculty f ON f.id = rp.instructor_id
       LEFT JOIN departments d ON d.id = f.department_id
      WHERE rp.id = ? AND rp.deleted_at IS NULL`,
    [proposalId]
  );
  return prop || null;
}

// ── Queue ──────────────────────────────────────────────────────────────────

// GET /api/reviews — the chair's pending queue (both review tracks).
router.get('/', chairOnly, async (req, res, next) => {
  try {
    const filter = req.query.filter || 'all';
    let stageWhere = "rp.stage IN ('submitted','research_hearing','in_house_review')";
    if (filter === 'submitted')    stageWhere = "rp.stage = 'submitted'";
    if (filter === 'under_review') stageWhere = "rp.stage IN ('research_hearing','in_house_review')";

    // The panel columns are aggregated per proposal for its *current* round,
    // so the queue can show "2/3 reviews in" without a query per row.
    const [proposals] = await db.query(
      `SELECT rp.*, i.first_name, i.last_name, d.name AS department,
              (SELECT COUNT(*) FROM review_assignments a
                WHERE a.proposal_id = rp.id AND a.stage = rp.stage
                  AND a.round = (SELECT COALESCE(MAX(a2.round),1) FROM review_assignments a2
                                  WHERE a2.proposal_id = rp.id AND a2.stage = rp.stage)
                  AND a.status <> 'declined') AS panel_assigned,
              (SELECT COUNT(*) FROM review_assignments a
                WHERE a.proposal_id = rp.id AND a.stage = rp.stage
                  AND a.round = (SELECT COALESCE(MAX(a2.round),1) FROM review_assignments a2
                                  WHERE a2.proposal_id = rp.id AND a2.stage = rp.stage)
                  AND a.status = 'submitted') AS panel_submitted
       FROM research_proposals rp
       JOIN faculty i ON rp.instructor_id = i.id
       JOIN departments d ON i.department_id  = d.id
       WHERE ${stageWhere} AND rp.deleted_at IS NULL
       ORDER BY rp.submitted_at ASC`
    );

    const [[counts]] = await db.query(
      `SELECT
         SUM(stage IN ('submitted','research_hearing','in_house_review')) AS all_count,
         SUM(stage = 'submitted')                                        AS submitted_count,
         SUM(stage IN ('research_hearing','in_house_review'))             AS under_review_count
       FROM research_proposals WHERE deleted_at IS NULL`
    );

    const settings = await reviewSettings();
    res.json({ proposals, counts, min_reviewers: settings.minReviewers });
  } catch (err) { next(err); }
});

// ── Panel management (chair) ───────────────────────────────────────────────

// GET /api/reviews/eligible-reviewers?proposal_id= — the pool, conflicts flagged.
router.get('/eligible-reviewers', chairOnly, async (req, res, next) => {
  try {
    const proposalId = parseInt(req.query.proposal_id, 10);
    if (!Number.isInteger(proposalId)) return res.status(400).json({ error: 'proposal_id is required.' });

    const pool = await eligibleReviewers(proposalId);
    if (pool === null) return res.status(404).json({ error: 'Proposal not found.' });

    // Anyone already on this round's panel is not offered again.
    const prop = await loadProposal(proposalId);
    const stage = REVIEW_STAGES.includes(prop.stage) ? prop.stage : resolveTarget('start_review', prop.submission_type);
    const round = await currentRound(proposalId, stage);
    const [existing] = await db.query(
      'SELECT reviewer_id FROM review_assignments WHERE proposal_id = ? AND stage = ? AND round = ?',
      [proposalId, stage, round]
    );
    const assigned = new Set(existing.map(e => e.reviewer_id));

    res.json({
      stage,
      round,
      reviewers: pool.map(r => ({ ...r, already_assigned: assigned.has(r.id) })),
    });
  } catch (err) { next(err); }
});

// POST /api/reviews/:proposalId/assignments — seat a panel.
router.post('/:proposalId/assignments', chairOnly, auditLog('create', 'review_assignment'), async (req, res, next) => {
  try {
    const proposalId = parseId(req, res, 'proposalId');
    if (proposalId === null) return;

    const { reviewer_ids: reviewerIds, due_date: dueDate } = req.body;
    if (!Array.isArray(reviewerIds) || reviewerIds.length === 0) {
      return res.status(400).json({ error: 'Select at least one reviewer.' });
    }

    const prop = await loadProposal(proposalId);
    if (!prop) return res.status(404).json({ error: 'Proposal not found.' });
    if (!REVIEW_STAGES.includes(prop.stage)) {
      return res.status(409).json({
        error: `A panel can only be seated once the review has started — this submission is at "${prop.stage}".`,
      });
    }

    // The one conflict the system can prove is a hard block, not a warning.
    const pool = await eligibleReviewers(proposalId);
    const byId = new Map(pool.map(r => [r.id, r]));
    for (const rid of reviewerIds) {
      const candidate = byId.get(Number(rid));
      if (!candidate) return res.status(400).json({ error: `User ${rid} is not eligible to review.` });
      if (candidate.conflict) {
        return res.status(409).json({
          error: `${candidate.name} cannot review this submission — ${candidate.conflict_reason.toLowerCase()}.`,
        });
      }
    }

    const round = await currentRound(proposalId, prop.stage);
    const conn = await db.getConnection();
    await conn.beginTransaction();
    try {
      for (const rid of reviewerIds) {
        // INSERT IGNORE against uq_assignment: re-seating a panel that already
        // holds someone is a no-op for them rather than a failed request.
        await conn.query(
          `INSERT IGNORE INTO review_assignments
             (proposal_id, reviewer_id, stage, round, due_date, assigned_by)
           VALUES (?,?,?,?,?,?)`,
          [proposalId, Number(rid), prop.stage, round, dueDate || null, req.user.id]
        );
      }
      await conn.commit(); conn.release();
    } catch (e) { await conn.rollback(); conn.release(); throw e; }

    for (const rid of reviewerIds) {
      await NotificationService.notify({
        userId: Number(rid),
        title: 'Review assignment',
        message: `You have been assigned to review "${prop.title}".`,
        icon: 'fa-clipboard-check',
        link: `/reviews`,
        category: 'proposal_updates',
      });
    }

    res.locals.auditEntityId = proposalId;
    res.locals.auditNewValues = { stage: prop.stage, round, reviewer_ids: reviewerIds, due_date: dueDate || null };

    const panel = await panelSummary(proposalId, prop.stage, round, { includeIdentities: true });
    res.status(201).json({ message: 'Panel updated.', panel });
  } catch (err) { next(err); }
});

// DELETE /api/reviews/assignments/:id — unseat a reviewer who has not scored.
router.delete('/assignments/:id', chairOnly, auditLog('delete', 'review_assignment'), async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;

    const [[a]] = await db.query('SELECT id, status, proposal_id FROM review_assignments WHERE id = ?', [id]);
    if (!a) return res.status(404).json({ error: 'Assignment not found.' });
    if (a.status === 'submitted') {
      return res.status(409).json({ error: 'That reviewer has already submitted a score sheet. It cannot be withdrawn.' });
    }

    await db.query('DELETE FROM review_assignments WHERE id = ?', [id]);
    res.locals.auditEntityId = a.proposal_id;
    res.json({ message: 'Reviewer removed from the panel.' });
  } catch (err) { next(err); }
});

// GET /api/reviews/:proposalId/panel — the roster and aggregate.
// Reviewer identities are for the chair only; a proponent sees the shape of
// the panel and, once decided, the scores — never who gave them.
router.get('/:proposalId/panel', async (req, res, next) => {
  try {
    const proposalId = parseId(req, res, 'proposalId');
    if (proposalId === null) return;

    const prop = await loadProposal(proposalId);
    if (!prop) return res.status(404).json({ error: 'Proposal not found.' });

    const chair = isChair(req.user);
    const isOwner = req.user.id === prop.owner_user_id;
    const [[ownAssignment]] = await db.query(
      'SELECT id FROM review_assignments WHERE proposal_id = ? AND reviewer_id = ? LIMIT 1',
      [proposalId, req.user.id]
    );
    if (!chair && !isOwner && !ownAssignment) {
      return res.status(403).json({ error: 'You do not have access to this panel.' });
    }

    const stage = REVIEW_STAGES.includes(prop.stage)
      ? prop.stage
      : resolveTarget('start_review', prop.submission_type);
    const round = await currentRound(proposalId, stage);
    const panel = await panelSummary(proposalId, stage, round, { includeIdentities: chair });

    const settings = await reviewSettings();
    res.json({
      ...panel,
      min_reviewers: settings.minReviewers,
      quorum_met: panel.submitted_count >= settings.minReviewers,
    });
  } catch (err) { next(err); }
});

// ── Reviewer-facing ────────────────────────────────────────────────────────

// GET /api/reviews/my-assignments?status= — the caller's own queue.
router.get('/my-assignments', async (req, res, next) => {
  try {
    const conds = ['a.reviewer_id = ?', 'rp.deleted_at IS NULL'];
    const params = [req.user.id];
    if (req.query.status) {
      if (!['pending', 'declined', 'submitted'].includes(req.query.status)) {
        return res.status(400).json({ error: 'Invalid status.' });
      }
      conds.push('a.status = ?');
      params.push(req.query.status);
    }

    const [rows] = await db.query(
      `SELECT a.id, a.proposal_id, a.stage, a.round, a.status, a.due_date, a.submitted_at,
              rp.title, rp.submission_type,
              DATEDIFF(CURDATE(), a.due_date) AS days_past_due,
              r.total_score, r.recommendation
         FROM review_assignments a
         JOIN research_proposals rp ON rp.id = a.proposal_id
         LEFT JOIN reviews r ON r.assignment_id = a.id
        WHERE ${conds.join(' AND ')}
        ORDER BY a.status = 'submitted', a.due_date IS NULL, a.due_date ASC, a.assigned_at DESC`,
      params
    );

    res.json({
      assignments: rows.map(r => ({
        ...r,
        overdue: r.status === 'pending' && r.days_past_due !== null && r.days_past_due > 0,
        total_score: r.total_score === null ? null : Number(r.total_score),
      })),
    });
  } catch (err) { next(err); }
});

// GET /api/reviews/assignments/:id — the score sheet's working set.
router.get('/assignments/:id', async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;

    const [[a]] = await db.query(
      `SELECT a.*, rp.title, rp.submission_type
         FROM review_assignments a
         JOIN research_proposals rp ON rp.id = a.proposal_id
        WHERE a.id = ?`,
      [id]
    );
    if (!a) return res.status(404).json({ error: 'Assignment not found.' });
    // Ownership, not role: this is the reviewer's own sheet.
    if (a.reviewer_id !== req.user.id) {
      return res.status(403).json({ error: 'That assignment belongs to another reviewer.' });
    }

    const prop = await loadProposal(a.proposal_id);
    const settings = await reviewSettings();
    const rubric = await activeRubric(a.submission_type);

    const [documents] = await db.query(
      'SELECT id, doc_type, file_name, file_path FROM proposal_documents WHERE proposal_id = ?',
      [a.proposal_id]
    );

    // Under blind review the proponent's identity is withheld from the sheet.
    const proposal = {
      id: prop.id,
      title: prop.title,
      submission_type: prop.submission_type,
      stage: prop.stage,
      ...(settings.blind ? {} : { owner_name: prop.owner_name, department: prop.department }),
    };

    // A previously submitted sheet is returned read-only so a reviewer can see
    // what they filed.
    let scores = [];
    if (a.status === 'submitted') {
      const [rows] = await db.query(
        `SELECT s.criterion_id, s.score, s.remarks
           FROM review_scores s
           JOIN reviews r ON r.id = s.review_id
          WHERE r.assignment_id = ?`,
        [id]
      );
      scores = rows.map(r => ({ ...r, score: Number(r.score) }));
    }

    res.json({ assignment: a, proposal, rubric, blind: settings.blind, scores });
  } catch (err) { next(err); }
});

// POST /api/reviews/assignments/:id/decline — step aside, with a reason.
router.post('/assignments/:id/decline', auditLog('update', 'review_assignment'), async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;

    const [[a]] = await db.query('SELECT * FROM review_assignments WHERE id = ?', [id]);
    if (!a) return res.status(404).json({ error: 'Assignment not found.' });
    if (a.reviewer_id !== req.user.id) {
      return res.status(403).json({ error: 'That assignment belongs to another reviewer.' });
    }
    if (a.status !== 'pending') {
      return res.status(409).json({ error: `This assignment is already "${a.status}".` });
    }
    const remarks = String(req.body.coi_remarks || '').trim();
    if (!remarks) return res.status(400).json({ error: 'Give a reason for declining.' });

    await db.query(
      "UPDATE review_assignments SET status = 'declined', coi_declared = 1, coi_remarks = ? WHERE id = ?",
      [remarks.slice(0, 500), id]
    );

    if (a.assigned_by) {
      await NotificationService.notify({
        userId: a.assigned_by,
        title: 'Review declined',
        message: `A reviewer declined an assignment: ${remarks.slice(0, 120)}`,
        icon: 'fa-user-slash',
        link: `/research/${a.proposal_id}`,
        category: 'proposal_updates',
      });
    }

    res.locals.auditEntityId = a.proposal_id;
    res.json({ message: 'Assignment declined.' });
  } catch (err) { next(err); }
});

// POST /api/reviews/assignments/:id/submit — the score sheet.
// This records a reviewer's judgement. It must not move the proposal's stage;
// only the chair's decision does that.
router.post('/assignments/:id/submit', auditLog('create', 'review_score'), async (req, res, next) => {
  try {
    const id = parseId(req, res);
    if (id === null) return;

    const { scores, comments, recommendation } = req.body;
    if (!Array.isArray(scores)) return res.status(400).json({ error: 'scores must be an array.' });
    if (!String(comments || '').trim()) return res.status(400).json({ error: 'Overall comments are required.' });

    const conn = await db.getConnection();
    await conn.beginTransaction();
    try {
      const [[a]] = await conn.query(
        `SELECT a.*, rp.submission_type
           FROM review_assignments a
           JOIN research_proposals rp ON rp.id = a.proposal_id
          WHERE a.id = ? FOR UPDATE`,
        [id]
      );
      if (!a) { await conn.rollback(); conn.release(); return res.status(404).json({ error: 'Assignment not found.' }); }
      if (a.reviewer_id !== req.user.id) {
        await conn.rollback(); conn.release();
        return res.status(403).json({ error: 'That assignment belongs to another reviewer.' });
      }
      if (a.status !== 'pending') {
        await conn.rollback(); conn.release();
        return res.status(409).json({ error: `This assignment is already "${a.status}".` });
      }

      const rubric = await activeRubric(a.submission_type, conn);
      if (!rubric) {
        await conn.rollback(); conn.release();
        return res.status(409).json({ error: 'No scoring instrument is active for this submission type.' });
      }

      // Every criterion must be scored, in range. A partial sheet is not a review.
      const given = new Map();
      for (const s of scores) {
        const v = Number(s.score);
        if (Number.isFinite(v)) given.set(Number(s.criterion_id), v);
      }
      for (const c of rubric.criteria) {
        const v = given.get(c.id);
        if (v === undefined) {
          await conn.rollback(); conn.release();
          return res.status(400).json({ error: `"${c.label}" has not been scored.` });
        }
        if (v < 0 || v > Number(c.max_score)) {
          await conn.rollback(); conn.release();
          return res.status(400).json({ error: `"${c.label}" must be scored between 0 and ${c.max_score}.` });
        }
      }

      const settings = await reviewSettings(conn);
      const total = weightedTotal(rubric.criteria, given);
      const rec = ['approve', 'revise', 'reject'].includes(recommendation)
        ? recommendation
        : bandedRecommendation(total, settings);

      // A scored review is not a decision: is_panel_decision = 0, and the
      // `decision` column carries the reviewer's recommendation only.
      const [ins] = await conn.query(
        `INSERT INTO reviews
           (proposal_id, reviewer_id, assignment_id, rubric_id, decision, stage, comments,
            total_score, recommendation, round, is_panel_decision, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,0,NOW())`,
        [a.proposal_id, req.user.id, a.id, rubric.id, rec, a.stage,
         String(comments).trim(), total, rec, a.round]
      );

      const remarksBy = new Map(scores.map(s => [Number(s.criterion_id), s.remarks]));
      for (const c of rubric.criteria) {
        await conn.query(
          'INSERT INTO review_scores (review_id, criterion_id, score, remarks) VALUES (?,?,?,?)',
          [ins.insertId, c.id, given.get(c.id), remarksBy.get(c.id)?.toString().slice(0, 500) || null]
        );
      }

      await conn.query(
        "UPDATE review_assignments SET status = 'submitted', submitted_at = NOW() WHERE id = ?",
        [id]
      );
      await conn.commit(); conn.release();

      if (a.assigned_by) {
        await NotificationService.notify({
          userId: a.assigned_by,
          title: 'Review submitted',
          message: `A score sheet has been filed (${total}%, recommends ${rec}).`,
          icon: 'fa-clipboard-check',
          link: `/research/${a.proposal_id}`,
          category: 'proposal_updates',
        });
      }

      res.locals.auditEntityId = a.proposal_id;
      res.locals.auditNewValues = { assignment_id: id, total_score: total, recommendation: rec };
      res.status(201).json({ message: 'Review submitted.', total_score: total, recommendation: rec });
    } catch (e) { await conn.rollback(); conn.release(); throw e; }
  } catch (err) { next(err); }
});

// ── Panel decision (chair) ─────────────────────────────────────────────────

// The whole of the old POST / handler lives here now, with the quorum gate in
// front of it. This is the only endpoint in the file that moves a stage.
async function recordDecision(req, res, next, proposalId) {
  try {
    const { decision, comments, override_reason: overrideReason } = req.body;
    if (!proposalId || !decision || !comments) {
      return res.status(400).json({ error: 'proposal_id, decision, and comments are required.' });
    }
    if (!['approve', 'revise', 'reject'].includes(decision)) {
      return res.status(400).json({ error: 'Invalid decision.' });
    }

    const conn = await db.getConnection();
    await conn.beginTransaction();
    try {
      const [[prop]] = await conn.query(
        `SELECT rp.title, rp.submission_type, rp.stage, i.user_id FROM research_proposals rp
         JOIN faculty i ON rp.instructor_id=i.id WHERE rp.id=? AND rp.deleted_at IS NULL`, [proposalId]
      );
      if (!prop) { await conn.rollback(); conn.release(); return res.status(404).json({ error: 'Proposal not found.' }); }

      const targetStage = resolveTarget(decision, prop.submission_type);
      if (!canTransition(prop.submission_type, prop.stage, targetStage)) {
        await conn.rollback(); conn.release();
        return res.status(409).json({ error: `Cannot move from "${prop.stage}" to "${targetStage}".` });
      }

      // Quorum: enough reviewers must have filed before the panel decides.
      // Only checked at a review stage — a decision taken before a hearing was
      // ever convened has no panel to be short of.
      const settings = await reviewSettings(conn);
      let finalComments = String(comments).trim();
      if (REVIEW_STAGES.includes(prop.stage) && settings.minReviewers > 0) {
        const round = await currentRound(proposalId, prop.stage, conn);
        const [[{ n }]] = await conn.query(
          "SELECT COUNT(*) AS n FROM review_assignments WHERE proposal_id = ? AND stage = ? AND round = ? AND status = 'submitted'",
          [proposalId, prop.stage, round]
        );
        const submitted = Number(n);
        if (submitted < settings.minReviewers) {
          if (!String(overrideReason || '').trim()) {
            await conn.rollback(); conn.release();
            return res.status(409).json({
              error: `${submitted} of ${settings.minReviewers} required reviews have been filed.`,
              reason: 'quorum',
              submitted_count: submitted,
              min_reviewers: settings.minReviewers,
            });
          }
          // The override is part of the record, not a silent bypass.
          finalComments = `[Quorum override] ${String(overrideReason).trim()}\n\n${finalComments}`;
        }
      }

      const newStatus  = STAGE_STATUS[targetStage];
      const approvedAt = decision === 'approve' ? new Date() : null;

      await conn.query(
        `INSERT INTO reviews (proposal_id, reviewer_id, decision, stage, comments, is_panel_decision, created_at)
         VALUES (?,?,?,?,?,1,NOW())`,
        [proposalId, req.user.id, decision, prop.stage, finalComments]
      );
      await conn.query(
        `UPDATE research_proposals SET status=?, stage=?, stage_changed_at=NOW(),
         approved_at=COALESCE(?,approved_at), updated_at=NOW() WHERE id=?`,
        [newStatus, targetStage, approvedAt, proposalId]
      );

      await conn.commit(); conn.release();

      res.locals.auditEntityId  = proposalId;
      res.locals.auditNewValues = { decision, stage: targetStage, status: newStatus, comments: finalComments };

      await NotificationService.notifyProposalStatusChange(proposalId, decision);

      res.json({
        message: { approve: 'Proposal approved!', revise: 'Revision requested.', reject: 'Proposal rejected.' }[decision],
      });
    } catch (e) { await conn.rollback(); conn.release(); throw e; }
  } catch (err) { next(err); }
}

// POST /api/reviews/:proposalId/decision — the panel decision.
router.post('/:proposalId/decision', chairOnly, auditLog('review_decision', 'proposal'), async (req, res, next) => {
  const proposalId = parseId(req, res, 'proposalId');
  if (proposalId === null) return;
  return recordDecision(req, res, next, proposalId);
});

// POST /api/reviews — the pre-panel shape of the same act, kept so a client
// build deployed before the split keeps working. Prefer /:proposalId/decision.
router.post('/', chairOnly, auditLog('review_decision', 'proposal'), async (req, res, next) =>
  recordDecision(req, res, next, parseInt(req.body.proposal_id, 10) || null)
);

// ── Start the review track ─────────────────────────────────────────────────

// PATCH /api/reviews/:proposalId/mark — start the type-specific review track
// (Research Hearing for proposals, In-House Review for complete papers).
router.patch('/:proposalId/mark', chairOnly, auditLog('start_review', 'proposal'), async (req, res, next) => {
  try {
    const proposalId = parseId(req, res, 'proposalId');
    if (proposalId === null) return;

    const [[prop]] = await db.query(
      'SELECT submission_type, stage FROM research_proposals WHERE id=? AND deleted_at IS NULL',
      [proposalId]
    );
    if (!prop) return res.status(404).json({ error: 'Proposal not found.' });

    const targetStage = resolveTarget('start_review', prop.submission_type);
    if (!canTransition(prop.submission_type, prop.stage, targetStage))
      return res.status(409).json({ error: `Cannot move from "${prop.stage}" to "${targetStage}".` });

    await db.query(
      "UPDATE research_proposals SET status='under_review', stage=?, stage_changed_at=NOW(), updated_at=NOW() WHERE id=? AND deleted_at IS NULL",
      [targetStage, proposalId]
    );
    res.json({ success: true, stage: targetStage });
  } catch (err) { next(err); }
});

module.exports = router;
