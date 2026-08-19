const router = require('express').Router();
const bcrypt = require('bcrypt');
const multer = require('multer');
const path   = require('path');
const fs     = require('fs');
const { v4: uuidv4 } = require('uuid');
const db     = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { strictLimiter } = require('../middleware/rateLimiter');
const { validateMagicBytes } = require('../middleware/upload');
const { CAMPUS_OPTIONS } = require('../constants/workflow');

router.use(verifyToken);

// ── Photo upload multer config ─────────────────────────────────────────────────
const PHOTO_DIR = path.join(__dirname, '..', process.env.UPLOAD_PATH || 'uploads', 'photos');

const photoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    fs.mkdirSync(PHOTO_DIR, { recursive: true });
    cb(null, PHOTO_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${uuidv4()}${ext}`);
  },
});

const PHOTO_MIMES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

const photoUpload = multer({
  storage: photoStorage,
  fileFilter: (_req, file, cb) => {
    if (PHOTO_MIMES.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Invalid image type. Allowed: JPG, PNG, GIF, WebP.'), false);
  },
  limits: { fileSize: 2 * 1024 * 1024 }, // 2 MB
});

// GET /api/settings — current user profile
router.get('/', async (req, res, next) => {
  try {
    const [userRows] = await db.query(
      'SELECT id, email, role FROM users WHERE id=? AND deleted_at IS NULL', [req.user.id]
    );
    const [instrRows] = await db.query(
      `SELECT i.*, d.name AS department_name FROM faculty i
       LEFT JOIN departments d ON d.id = i.department_id WHERE i.user_id=?`,
      [req.user.id]
    );
    const [prefRows] = await db.query(
      'SELECT proposal_updates, progress_reminders, announcements FROM user_notification_prefs WHERE user_id=?',
      [req.user.id]
    );
    // photo lives on faculty, not users — merge it in for the client's convenience
    const user = userRows[0] ? { ...userRows[0], photo: instrRows[0]?.photo || null } : null;
    res.json({
      user,
      faculty: instrRows[0] || null,
      notification_prefs: prefRows[0] || null,
    });
  } catch (err) { next(err); }
});

// PATCH /api/settings/profile — update name, campus, bio, and researcher identifiers
router.patch('/profile', async (req, res, next) => {
  try {
    const { first_name, last_name, campus, bio, google_scholar_url, orcid, scopus_url } = req.body;
    if (!first_name || !last_name)
      return res.status(400).json({ error: 'First and last name are required.' });
    if (first_name.trim().length > 100 || last_name.trim().length > 100)
      return res.status(400).json({ error: 'Name fields must be 100 characters or less.' });

    const updates = ['first_name=?', 'last_name=?', 'bio=?', 'updated_at=NOW()'];
    const params = [
      first_name.trim(),
      last_name.trim(),
      (bio || '').substring(0, 300)
    ];

    // Campus is a fixed roster — reject anything off it so the column stays
    // comparable with the presenter_campus values recorded on proposals.
    if (campus !== undefined) {
      if (campus && !CAMPUS_OPTIONS.includes(campus))
        return res.status(400).json({ error: 'Invalid campus selection.' });
      updates.push('campus=?');
      params.push(campus || null);
    }

    if (google_scholar_url !== undefined) {
      updates.push('google_scholar_url=?');
      params.push(google_scholar_url ? google_scholar_url.substring(0, 255) : null);
    }
    if (orcid !== undefined) {
      updates.push('orcid=?');
      params.push(orcid ? orcid.substring(0, 50) : null);
    }
    if (scopus_url !== undefined) {
      updates.push('scopus_url=?');
      params.push(scopus_url ? scopus_url.substring(0, 255) : null);
    }

    params.push(req.user.id);
    await db.query(
      `UPDATE faculty SET ${updates.join(', ')} WHERE user_id=?`,
      params
    );
    res.json({ message: 'Profile updated successfully.' });
  } catch (err) { next(err); }
});

// POST /api/settings/photo — upload profile photo
router.post('/photo', photoUpload.single('photo'), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'No photo file provided.' });

    // Validate actual image content via magic bytes
    if (!validateMagicBytes(req.file.path, req.file.mimetype)) {
      try { fs.unlinkSync(req.file.path); } catch { /* ignore */ }
      return res.status(400).json({ error: 'File content does not match its type. Upload rejected.' });
    }

    // Photo lives on faculty, not users. A user without an instructor
    // record (e.g. an admin with no faculty profile) has nowhere to store one.
    const [existing] = await db.query('SELECT photo FROM faculty WHERE user_id=?', [req.user.id]);
    if (!existing.length) {
      try { fs.unlinkSync(req.file.path); } catch { /* ignore */ }
      return res.status(400).json({ error: 'Only users with a faculty profile can upload a photo.' });
    }
    const oldPhoto = existing[0].photo;
    if (oldPhoto) {
      const oldPath = path.join(PHOTO_DIR, oldPhoto);
      try { if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath); } catch { /* ignore */ }
    }

    const newFilename = req.file.filename;
    await db.query('UPDATE faculty SET photo=?, updated_at=NOW() WHERE user_id=?', [newFilename, req.user.id]);

    res.json({ message: 'Profile photo updated.', photo: newFilename });
  } catch (err) {
    // Clean up uploaded file on error
    if (req.file?.path) { try { fs.unlinkSync(req.file.path); } catch { /* ignore */ } }
    next(err);
  }
});

// PATCH /api/settings/password — change password
router.patch('/password', strictLimiter, async (req, res, next) => {
  try {
    const { current_password, new_password, new_password_confirm } = req.body;
    if (!current_password || !new_password || !new_password_confirm)
      return res.status(400).json({ error: 'All password fields are required.' });
    if (new_password.length < 8)
      return res.status(400).json({ error: 'New password must be at least 8 characters.' });
    if (new_password !== new_password_confirm)
      return res.status(400).json({ error: 'New passwords do not match.' });

    const [[user]] = await db.query('SELECT password FROM users WHERE id=?', [req.user.id]);
    if (!user || !(await bcrypt.compare(current_password, user.password)))
      return res.status(400).json({ error: 'Current password is incorrect.' });

    const hashed = await bcrypt.hash(new_password, 12);
    await db.query('UPDATE users SET password=?, updated_at=NOW() WHERE id=?', [hashed, req.user.id]);
    res.json({ message: 'Password changed successfully.' });
  } catch (err) { next(err); }
});

// PATCH /api/settings/notifications — persist notification preferences
router.patch('/notifications', async (req, res, next) => {
  try {
    const {
      proposal_updates   = true,
      progress_reminders = true,
      announcements      = true,
    } = req.body;

    // Upsert into user_notification_prefs (created by migration 008)
    await db.query(
      `INSERT INTO user_notification_prefs (user_id, proposal_updates, progress_reminders, announcements, updated_at)
       VALUES (?, ?, ?, ?, NOW())
       ON DUPLICATE KEY UPDATE
         proposal_updates   = VALUES(proposal_updates),
         progress_reminders = VALUES(progress_reminders),
         announcements      = VALUES(announcements),
         updated_at         = NOW()`,
      [req.user.id, proposal_updates ? 1 : 0, progress_reminders ? 1 : 0, announcements ? 1 : 0]
    );
    res.json({ message: 'Notification preferences saved.' });
  } catch (err) { next(err); }
});

module.exports = router;



