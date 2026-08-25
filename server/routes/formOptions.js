/**
 * Submission form option lists (migration 044).
 *
 * Serves the four classification sections of the EVSU R&D Proposal
 * Submission form — Sustainable Development Goal (Goal -> Target ->
 * Indicator), Cluster, Priority Agenda and Socioeconomic Objective — as data
 * rather than as hard-coded arrays in the client bundle, and lets an admin
 * add to or edit them at runtime.
 *
 * Reads are open to any authenticated user (the submission form needs them);
 * writes are admin-only, matching routes/categories.js.
 */

const express = require('express');
const router  = express.Router();
const db      = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');
const { sendSuccess, sendError }    = require('../utils/response');
const { auditLog }                  = require('../middleware/auditLog');
const { logger }                    = require('../utils/logger');

// The sections the submission form renders. An unknown list_key is rejected
// rather than silently creating an orphan list nothing displays.
const LIST_KEYS = [
  'sdg_goal', 'sdg_target', 'sdg_indicator',
  'cluster', 'priority_agenda', 'socioeconomic_objective',
];

// Lists whose rows hang off a parent: a target belongs to a goal, an
// indicator to a target. The three flat lists have no parent.
const PARENT_LIST = { sdg_target: 'sdg_goal', sdg_indicator: 'sdg_target' };

const MAX_LABEL = 500;
const MAX_CODE  = 20;

router.use(authenticate);

// Rejects a parent_id that isn't a row of the list this one must hang off —
// an indicator parented to a goal, say, would render nowhere.
async function validateParent(listKey, parentId) {
  const expected = PARENT_LIST[listKey];
  if (!expected) return parentId == null ? { ok: true, value: null }
    : { ok: false, error: `"${listKey}" options do not take a parent.` };

  const id = parseInt(parentId, 10);
  if (!Number.isInteger(id) || id < 1)
    return { ok: false, error: `A parent ${expected.replace('_', ' ')} is required for "${listKey}" options.` };

  const [[parent]] = await db.query('SELECT list_key FROM form_options WHERE id = ?', [id]);
  if (!parent) return { ok: false, error: 'Parent option not found.' };
  if (parent.list_key !== expected)
    return { ok: false, error: `Parent must be a "${expected}" option, not "${parent.list_key}".` };

  return { ok: true, value: id };
}

/* ─────────────────────────────────────────────
   GET /form-options
   Every option, grouped by list_key. Active-only by default so the
   submission form never offers a retired option; ?all=1 (admin/coordinator)
   also returns deactivated rows for the management screen.
   Optional ?list=cluster narrows it to one section.
   ───────────────────────────────────────────── */
router.get('/', async (req, res) => {
  try {
    const includeInactive = req.query.all === '1' && ['admin', 'coordinator'].includes(req.user.role);

    const where  = [];
    const params = [];
    if (!includeInactive) where.push('is_active = 1');
    if (req.query.list) {
      if (!LIST_KEYS.includes(req.query.list)) return sendError(res, 400, 'Unknown option list.');
      where.push('list_key = ?');
      params.push(req.query.list);
    }

    const [rows] = await db.query(
      `SELECT id, list_key, code, label, parent_id, sort_order, is_active
         FROM form_options
        ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY list_key, sort_order, id`,
      params
    );

    // Grouped rather than flat: every consumer wants one section at a time,
    // and this saves each of them re-bucketing the same array.
    const lists = Object.fromEntries(LIST_KEYS.map(k => [k, []]));
    for (const row of rows) {
      if (lists[row.list_key]) lists[row.list_key].push(row);
    }

    return sendSuccess(res, { lists });
  } catch (err) {
    logger.error('GET /form-options failed', { error: err.message });
    return sendError(res, 500, 'Failed to load form options');
  }
});

/* ─────────────────────────────────────────────
   POST /form-options  [admin only]
   Add an option to one of the lists.
   ───────────────────────────────────────────── */
router.post('/', requireRole('admin'), auditLog('create', 'form_option'), async (req, res) => {
  const listKey = req.body.list_key;
  const label   = (req.body.label || '').trim();
  const code    = (req.body.code || '').trim() || null;

  if (!LIST_KEYS.includes(listKey))  return sendError(res, 400, 'Unknown option list.');
  if (!label)                        return sendError(res, 400, 'Option label is required.');
  if (label.length > MAX_LABEL)      return sendError(res, 400, `Label must be ${MAX_LABEL} characters or less.`);
  if (code && code.length > MAX_CODE) return sendError(res, 400, `Code must be ${MAX_CODE} characters or less.`);

  const parent = await validateParent(listKey, req.body.parent_id);
  if (!parent.ok) return sendError(res, 400, parent.error);

  try {
    // Default to the end of its list so a new option doesn't jump the
    // queue — the admin can reorder afterwards.
    let sortOrder = parseInt(req.body.sort_order, 10);
    if (!Number.isInteger(sortOrder) || sortOrder < 0) {
      const [[last]] = await db.query(
        `SELECT COALESCE(MAX(sort_order), 0) + 1 AS next FROM form_options
          WHERE list_key = ? AND parent_id <=> ?`,
        [listKey, parent.value]
      );
      sortOrder = last.next;
    }

    const [result] = await db.query(
      `INSERT INTO form_options (list_key, code, label, parent_id, sort_order)
       VALUES (?, ?, ?, ?, ?)`,
      [listKey, code, label, parent.value, sortOrder]
    );

    res.locals.auditEntityId  = result.insertId;
    res.locals.auditNewValues = { list_key: listKey, code, label, parent_id: parent.value, sort_order: sortOrder };

    return sendSuccess(res,
      { id: result.insertId, list_key: listKey, code, label, parent_id: parent.value, sort_order: sortOrder, is_active: 1 },
      { message: 'Option added.', status: 201 }
    );
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return sendError(res, 409, 'That option already exists in this list.');
    logger.error('POST /form-options failed', { error: err.message });
    return sendError(res, 500, 'Failed to add option');
  }
});

/* ─────────────────────────────────────────────
   PUT /form-options/:id  [admin only]
   Rename / recode / reorder / re-enable an option. list_key is deliberately
   not editable: moving an option between lists would strand the proposals
   already linked to it under a section that no longer offers it.
   ───────────────────────────────────────────── */
router.put('/:id', requireRole('admin'), auditLog('update', 'form_option'), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id < 1) return sendError(res, 400, 'Invalid option id.');

  try {
    const [[existing]] = await db.query('SELECT * FROM form_options WHERE id = ?', [id]);
    if (!existing) return sendError(res, 404, 'Option not found.');

    const label = req.body.label !== undefined ? (req.body.label || '').trim() : existing.label;
    const code  = req.body.code  !== undefined ? ((req.body.code || '').trim() || null) : existing.code;

    if (!label)                        return sendError(res, 400, 'Option label is required.');
    if (label.length > MAX_LABEL)      return sendError(res, 400, `Label must be ${MAX_LABEL} characters or less.`);
    if (code && code.length > MAX_CODE) return sendError(res, 400, `Code must be ${MAX_CODE} characters or less.`);

    let parentId = existing.parent_id;
    if (req.body.parent_id !== undefined) {
      const parent = await validateParent(existing.list_key, req.body.parent_id);
      if (!parent.ok) return sendError(res, 400, parent.error);
      if (parent.value === id) return sendError(res, 400, 'An option cannot be its own parent.');
      parentId = parent.value;
    }

    const sortOrder = req.body.sort_order !== undefined
      ? (Number.isInteger(parseInt(req.body.sort_order, 10)) ? parseInt(req.body.sort_order, 10) : existing.sort_order)
      : existing.sort_order;
    const isActive = req.body.is_active !== undefined
      ? (req.body.is_active ? 1 : 0)
      : existing.is_active;

    await db.query(
      `UPDATE form_options SET code = ?, label = ?, parent_id = ?, sort_order = ?, is_active = ?
        WHERE id = ?`,
      [code, label, parentId, sortOrder, isActive, id]
    );

    res.locals.auditEntityId    = id;
    res.locals.auditOldValues   = { code: existing.code, label: existing.label, parent_id: existing.parent_id, sort_order: existing.sort_order, is_active: existing.is_active };
    res.locals.auditNewValues   = { code, label, parent_id: parentId, sort_order: sortOrder, is_active: isActive };

    return sendSuccess(res, { id }, { message: 'Option updated.' });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return sendError(res, 409, 'That option already exists in this list.');
    logger.error('PUT /form-options/:id failed', { error: err.message });
    return sendError(res, 500, 'Failed to update option');
  }
});

/* ─────────────────────────────────────────────
   DELETE /form-options/:id  [admin only]
   Soft delete, same reasoning as categories: proposal_form_options cascades,
   so a hard delete would silently rewrite the classification of every
   proposal that had picked this option. Deactivating hides it from the
   submission form while leaving past selections readable.
   ───────────────────────────────────────────── */
router.delete('/:id', requireRole('admin'), auditLog('delete', 'form_option'), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id) || id < 1) return sendError(res, 400, 'Invalid option id.');

  try {
    const [[existing]] = await db.query('SELECT list_key, label FROM form_options WHERE id = ?', [id]);
    if (!existing) return sendError(res, 404, 'Option not found.');

    // Deactivating an SDG goal has to take its targets and indicators with
    // it, or the drill-down would offer children of a hidden parent.
    await db.query(
      `UPDATE form_options SET is_active = 0
        WHERE id = ?
           OR parent_id = ?
           OR parent_id IN (SELECT id FROM (SELECT id FROM form_options WHERE parent_id = ?) AS children)`,
      [id, id, id]
    );

    res.locals.auditEntityId  = id;
    res.locals.auditOldValues = existing;

    return sendSuccess(res, { id }, { message: 'Option deactivated.' });
  } catch (err) {
    logger.error('DELETE /form-options/:id failed', { error: err.message });
    return sendError(res, 500, 'Failed to deactivate option');
  }
});

module.exports = router;
