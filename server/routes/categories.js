const express = require('express');
const router  = express.Router();
const db      = require('../config/db');
const { authenticate, requireRole } = require('../middleware/auth');
const { sendSuccess, sendError }    = require('../utils/response');
const { logger }                    = require('../utils/logger');

// All routes require authentication
router.use(authenticate);

/* ─────────────────────────────────────────────
   GET /categories
   Returns active categories. Admins/coordinators can pass ?all=1 to also
   see disabled ones (needed for the category management screen).
   ───────────────────────────────────────────── */
router.get('/', async (req, res) => {
  try {
    const includeInactive = req.query.all === '1' && ['admin', 'coordinator'].includes(req.user.role);
    const [rows] = await db.query(
      `SELECT * FROM research_categories ${includeInactive ? '' : 'WHERE is_active = 1'} ORDER BY sort_order, name`
    );
    return sendSuccess(res, { categories: rows });
  } catch (err) {
    logger.error('GET /categories failed', { error: err.message });
    return sendError(res, 500, 'Failed to fetch categories');
  }
});

/* ─────────────────────────────────────────────
   POST /categories  [admin only]
   Create a new category
   ───────────────────────────────────────────── */
router.post('/', requireRole('admin'), async (req, res) => {
  const { name, description, color = '#8B1218', icon = 'fa-folder' } = req.body;
  if (!name?.trim()) return sendError(res, 400, 'Category name is required');

  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  try {
    const [result] = await db.query(
      'INSERT INTO research_categories (name, slug, description, color, icon) VALUES (?, ?, ?, ?, ?)',
      [name.trim(), slug, description || null, color, icon]
    );
    return sendSuccess(res, { id: result.insertId, name, slug }, { message: 'Category created', status: 201 });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return sendError(res, 409, 'Category name already exists');
    logger.error('POST /categories failed', { error: err.message });
    return sendError(res, 500, 'Failed to create category');
  }
});

/* ─────────────────────────────────────────────
   PUT /categories/:id  [admin only]
   ───────────────────────────────────────────── */
router.put('/:id', requireRole('admin'), async (req, res) => {
  const { name, description, color, icon, is_active, sort_order } = req.body;
  try {
    await db.query(
      `UPDATE research_categories
          SET name = COALESCE(?, name),
              description = COALESCE(?, description),
              color = COALESCE(?, color),
              icon  = COALESCE(?, icon),
              is_active   = COALESCE(?, is_active),
              sort_order  = COALESCE(?, sort_order)
        WHERE id = ?`,
      [name || null, description || null, color || null, icon || null,
       is_active ?? null, sort_order ?? null, req.params.id]
    );
    return sendSuccess(res, {}, { message: 'Category updated' });
  } catch (err) {
    logger.error('PUT /categories/:id failed', { error: err.message });
    return sendError(res, 500, 'Failed to update category');
  }
});

/* ─────────────────────────────────────────────
   DELETE /categories/:id  [admin only]
   Soft-retire a category by deactivating it. Categories are referenced by
   proposal_categories ON DELETE CASCADE, so a hard delete would silently
   strip the category off every proposal that used it.
   ───────────────────────────────────────────── */
router.delete('/:id', requireRole('admin'), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (Number.isNaN(id) || id <= 0) return sendError(res, 400, 'Invalid category id');
  try {
    const [result] = await db.query('UPDATE research_categories SET is_active = 0 WHERE id = ?', [id]);
    if (result.affectedRows === 0) return sendError(res, 404, 'Category not found');
    return sendSuccess(res, {}, { message: 'Category retired' });
  } catch (err) {
    logger.error('DELETE /categories/:id failed', { error: err.message });
    return sendError(res, 500, 'Failed to retire category');
  }
});

/* ─────────────────────────────────────────────
   GET /categories/proposal/:proposalId
   Get categories for a specific proposal
   ───────────────────────────────────────────── */
router.get('/proposal/:proposalId', async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT rc.* FROM research_categories rc
         JOIN proposal_categories pc ON rc.id = pc.category_id
        WHERE pc.proposal_id = ?`,
      [req.params.proposalId]
    );
    return sendSuccess(res, { categories: rows });
  } catch (err) {
    logger.error('GET /categories/proposal/:id failed', { error: err.message });
    return sendError(res, 500, 'Failed to fetch proposal categories');
  }
});

/* ─────────────────────────────────────────────
   PUT /categories/proposal/:proposalId
   Replace categories for a proposal (proposal owner)
   Body: { category_ids: [1, 3, 5] }
   ───────────────────────────────────────────── */
router.put('/proposal/:proposalId', async (req, res) => {
  const proposalId = parseInt(req.params.proposalId, 10);
  if (Number.isNaN(proposalId) || proposalId <= 0) return sendError(res, 400, 'Invalid proposal id');

  const { category_ids = [] } = req.body;
  if (!Array.isArray(category_ids) || category_ids.length > 5) {
    return sendError(res, 400, 'Provide 0–5 category IDs');
  }

  // Coerce to positive integers up front: anything else reaches the bulk INSERT
  // as-is and surfaces a foreign-key failure as a 500.
  const categoryIds = [...new Set(category_ids.map(n => parseInt(n, 10)))];
  if (categoryIds.some(n => Number.isNaN(n) || n <= 0)) {
    return sendError(res, 400, 'Category IDs must be positive integers');
  }

  // Verify ownership
  const [[proposal]] = await db.query(
    `SELECT rp.id FROM research_proposals rp
       JOIN faculty i ON rp.instructor_id = i.id
      WHERE rp.id = ? AND i.user_id = ?`,
    [proposalId, req.user.id]
  );
  const isAdmin = ['admin', 'coordinator'].includes(req.user.role);
  if (!proposal && !isAdmin) return sendError(res, 403, 'Forbidden');

  // Genuinely atomic this time: the delete and the re-insert are one
  // transaction, so a failure between them can no longer leave the proposal
  // with no categories at all.
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('DELETE FROM proposal_categories WHERE proposal_id = ?', [proposalId]);
    if (categoryIds.length > 0) {
      const vals = categoryIds.map(cid => [proposalId, cid]);
      await conn.query('INSERT INTO proposal_categories (proposal_id, category_id) VALUES ?', [vals]);
    }
    await conn.commit();
    return sendSuccess(res, {}, { message: 'Categories updated' });
  } catch (err) {
    await conn.rollback();
    logger.error('PUT /categories/proposal/:id failed', { error: err.message });
    return sendError(res, 500, 'Failed to update proposal categories');
  } finally {
    conn.release();
  }
});

module.exports = router;
