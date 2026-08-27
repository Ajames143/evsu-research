const router = require('express').Router();
const { verifyToken, requireRole } = require('../middleware/auth');
const { handle } = require('../core/http/handlers');
const db = require('../config/db');

/**
 * The two keys this endpoint manages. Only these are exposed — the rest of
 * system_settings (maintenance_mode, email_notifications, etc.) stay internal.
 */
const ALLOWED_KEYS = [
  'form_instructions_proposal',
  'form_instructions_complete_paper',
];

/**
 * GET /api/site-settings
 * Returns the public-facing site settings that the submission forms need.
 * Requires a valid session (no role restriction — faculty must read these).
 */
router.get('/', verifyToken, handle(async (req, res) => {
  const placeholders = ALLOWED_KEYS.map(() => '?').join(', ');
  const [rows] = await db.query(
    `SELECT setting_key, setting_value FROM system_settings WHERE setting_key IN (${placeholders})`,
    ALLOWED_KEYS
  );

  const result = {};
  for (const key of ALLOWED_KEYS) {
    const row = rows.find(r => r.setting_key === key);
    const raw = row?.setting_value || null;
    try {
      result[key] = raw ? JSON.parse(raw) : [];
    } catch {
      result[key] = raw ? [raw] : [];
    }
  }

  res.json({ data: result });
}));

/**
 * PUT /api/site-settings
 * Body: { form_instructions_proposal?: string[], form_instructions_complete_paper?: string[] }
 * Admin-only — updates one or both instruction lists.
 */
router.put('/', verifyToken, requireRole('admin'), handle(async (req, res) => {
  const updates = [];

  for (const key of ALLOWED_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(req.body, key)) continue;

    const value = req.body[key];
    if (!Array.isArray(value)) {
      return res.status(400).json({ error: `${key} must be an array of strings.` });
    }

    // Sanitise each item — trim whitespace and cap length to prevent runaway content.
    const items = value
      .map(s => (typeof s === 'string' ? s.trim() : String(s).trim()))
      .filter(s => s.length > 0)
      .slice(0, 20);   // max 20 instruction items

    updates.push([key, JSON.stringify(items), req.user.id]);
  }

  if (updates.length === 0) {
    return res.status(400).json({ error: 'No recognised keys provided.' });
  }

  for (const [key, value, userId] of updates) {
    await db.query(
      `INSERT INTO system_settings (setting_key, setting_value, updated_by)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
      [key, value, userId]
    );
  }

  res.json({ message: 'Instructions saved.' });
}));

module.exports = router;
