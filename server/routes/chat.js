const router  = require('express').Router();
const path    = require('path');
const multer  = require('multer');
const fs      = require('fs');
const xss     = require('xss');
const { v4: uuidv4 } = require('uuid');
const db      = require('../config/db');
const { verifyToken } = require('../middleware/auth');
const { validateMagicBytes } = require('../middleware/upload');

// ── Multer setup for chat file attachments ────────────────────────────────────
const chatUploadsDir = path.resolve(__dirname, '..', process.env.UPLOAD_PATH || 'uploads', 'chat');
if (!fs.existsSync(chatUploadsDir)) fs.mkdirSync(chatUploadsDir, { recursive: true });

const ALLOWED_CHAT_MIMES = [
  'image/jpeg', 'image/png', 'image/gif', 'image/webp',
  'application/pdf', 'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation'
];

const chatFileFilter = (_req, file, cb) => {
  if (ALLOWED_CHAT_MIMES.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Invalid file type. Only images and documents are allowed.'), false);
  }
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, chatUploadsDir),
  filename: (_req, file, cb) => {
    // UUID-based filename prevents filename enumeration (H-5 fix)
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${uuidv4()}${ext}`);
  },
});

const upload = multer({
  storage,
  fileFilter: chatFileFilter,
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB max
});

// All chat routes require authentication
router.use(verifyToken);

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/chat/conversations
// List all conversations the logged-in user participates in.
// ─────────────────────────────────────────────────────────────────────────────
router.get('/conversations', async (req, res, next) => {
  try {
    const userId = req.user.id;

    const [rows] = await db.query(
      `SELECT
         c.id,
         c.type,
         c.name,
         c.proposal_id,
         c.updated_at,
         -- Last message preview
         (SELECT content FROM messages
          WHERE conversation_id = c.id AND is_deleted = 0
          ORDER BY created_at DESC LIMIT 1) AS last_message,
         (SELECT created_at FROM messages
          WHERE conversation_id = c.id AND is_deleted = 0
          ORDER BY created_at DESC LIMIT 1) AS last_message_at,
         (SELECT sender_id FROM messages
          WHERE conversation_id = c.id AND is_deleted = 0
          ORDER BY created_at DESC LIMIT 1) AS last_sender_id,
         -- Unread count
         -- Messages you sent are never unread to you.
         (SELECT COUNT(*) FROM messages m
          WHERE m.conversation_id = c.id
            AND m.is_deleted = 0
            AND m.sender_id <> ?
            AND (cp2.last_read_at IS NULL OR m.created_at > cp2.last_read_at)
         ) AS unread_count,
         -- For direct chats: the other participant's info
         -- GROUP BY c.id collapses multiple other-participant rows for group chats
         MIN(p2.other_name)    AS other_name,
         MIN(p2.other_photo)   AS other_photo,
         MIN(p2.other_id)      AS other_user_id
       FROM conversations c
       JOIN conversation_participants cp  ON cp.conversation_id = c.id AND cp.user_id = ?
       JOIN conversation_participants cp2 ON cp2.conversation_id = c.id AND cp2.user_id = ?
       LEFT JOIN (
         SELECT
           cp3.conversation_id,
           CONCAT(COALESCE(i.first_name, u.role), ' ', COALESCE(i.last_name, '')) AS other_name,
           i.photo AS other_photo,
           u.id    AS other_id
         FROM conversation_participants cp3
         JOIN users u ON u.id = cp3.user_id
         LEFT JOIN faculty i ON u.id = i.user_id
       ) p2 ON p2.conversation_id = c.id AND p2.other_id != ?
       GROUP BY c.id, c.type, c.name, c.proposal_id, c.updated_at, cp2.last_read_at
       ORDER BY COALESCE(last_message_at, c.updated_at) DESC`,
      [userId, userId, userId, userId]
    );

    res.json({ conversations: rows });
  } catch (err) { next(err); }
});


// ─────────────────────────────────────────────────────────────────────────────
// POST /api/chat/conversations
// Create a new conversation (direct or proposal_group).
// Body: { type, targetUserId?, proposalId? }
// ─────────────────────────────────────────────────────────────────────────────
router.post('/conversations', async (req, res, next) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const userId = req.user.id;
    const { type, targetUserId, proposalId } = req.body;

    if (!['direct', 'proposal_group'].includes(type)) {
      await conn.rollback();
      return res.status(400).json({ error: 'Invalid conversation type.' });
    }

    if (type === 'direct') {
      if (!targetUserId) {
        await conn.rollback();
        return res.status(400).json({ error: 'targetUserId is required for direct chat.' });
      }
      if (Number(targetUserId) === userId) {
        await conn.rollback();
        return res.status(400).json({ error: 'Cannot message yourself.' });
      }

      // Confirm the target is a real, live account before creating a
      // conversation with them.
      const [[target]] = await conn.query(
        'SELECT id FROM users WHERE id = ? AND is_active = 1 AND deleted_at IS NULL',
        [Number(targetUserId)]
      );
      if (!target) {
        await conn.rollback();
        return res.status(404).json({ error: 'That user is not available for messaging.' });
      }

      // Serialize concurrent "start chat" requests for this exact pair of
      // users with a named lock, so two simultaneous clicks can't both pass
      // the "does a direct conversation already exist" check below and each
      // create their own duplicate conversation.
      const pairIds = [userId, Number(targetUserId)].sort((a, b) => a - b);
      const lockKey = `direct_conv_${pairIds[0]}_${pairIds[1]}`;
      const [[{ got }]] = await conn.query('SELECT GET_LOCK(?, 10) AS got', [lockKey]);
      if (!got) {
        await conn.rollback();
        return res.status(409).json({ error: 'Please try again.' });
      }

      try {
        // Check if direct conversation already exists between these two users
        const [existing] = await conn.query(
          `SELECT c.id FROM conversations c
           JOIN conversation_participants cp1 ON cp1.conversation_id = c.id AND cp1.user_id = ?
           JOIN conversation_participants cp2 ON cp2.conversation_id = c.id AND cp2.user_id = ?
           WHERE c.type = 'direct'
           LIMIT 1`,
          [userId, targetUserId]
        );

        if (existing.length > 0) {
          await conn.commit();
          return res.json({ conversation: existing[0] });
        }

        // Create new direct conversation
        const [result] = await conn.query(
          'INSERT INTO conversations (type, created_by) VALUES (?, ?)',
          ['direct', userId]
        );
        const convId = result.insertId;

        await conn.query(
          'INSERT INTO conversation_participants (conversation_id, user_id) VALUES (?, ?), (?, ?)',
          [convId, userId, convId, targetUserId]
        );

        await conn.commit();
        return res.status(201).json({ conversation: { id: convId, type: 'direct' } });
      } finally {
        await conn.query('SELECT RELEASE_LOCK(?)', [lockKey]);
      }
    }

    if (type === 'proposal_group') {
      if (!proposalId) {
        await conn.rollback();
        return res.status(400).json({ error: 'proposalId is required for group chat.' });
      }

      // Fetch proposal + lead researcher's user_id in one query
      const [[proposal]] = await conn.query(
        `SELECT rp.id, rp.instructor_id, rp.title, i.user_id AS lead_user_id
         FROM research_proposals rp
         JOIN faculty i ON i.id = rp.instructor_id
         WHERE rp.id = ?`,
        [proposalId]
      );
      if (!proposal) {
        await conn.rollback();
        return res.status(404).json({ error: 'Proposal not found.' });
      }

      const isOwner = req.user.instructor_id === proposal.instructor_id;
      const isAdminOrCoord = ['admin', 'coordinator'].includes(req.user.role);

      const [isCoAuthor] = await conn.query(
        'SELECT id FROM submission_authors WHERE proposal_id = ? AND instructor_id = ?',
        [proposalId, req.user.instructor_id || -1]
      );

      if (!isAdminOrCoord && !isOwner && isCoAuthor.length === 0) {
        await conn.rollback();
        return res.status(403).json({ error: 'You are not authorized to create a group chat for this proposal.' });
      }

      // Build participant set: always include current user + lead researcher
      const chosenIds = req.body.participantIds;
      const finalParticipantIds = new Set([userId, proposal.lead_user_id].filter(Boolean));

      if (Array.isArray(chosenIds) && chosenIds.length > 0) {
        // Frontend sent explicit selections — validate they are real user IDs
        const safeIds = chosenIds.map(Number).filter(n => !isNaN(n) && n > 0);
        if (safeIds.length > 0) {
          const [validUsers] = await conn.query(
            `SELECT id FROM users WHERE id IN (?) AND is_active = 1 AND deleted_at IS NULL`,
            [safeIds]
          );
          validUsers.forEach(u => finalParticipantIds.add(u.id));
        }
      } else {
        // No explicit selection — auto-add co-authors
        const [coAuthors] = await conn.query(
          `SELECT i.user_id FROM submission_authors sa
           JOIN faculty i ON i.id = sa.instructor_id
           WHERE sa.proposal_id = ? AND i.user_id IS NOT NULL`,
          [proposalId]
        );
        coAuthors.forEach(r => finalParticipantIds.add(r.user_id));
      }

      const participantValues = [...finalParticipantIds].filter(Boolean).map(uid => [uid]);

      // Check if group chat already exists for this proposal
      const [[existing]] = await conn.query(
        'SELECT id FROM conversations WHERE type = ? AND proposal_id = ? LIMIT 1',
        ['proposal_group', proposalId]
      );
      if (existing) {
        // Add all selected participants (INSERT IGNORE skips duplicates)
        if (participantValues.length > 0) {
          const insertVals = participantValues.map(([uid]) => [existing.id, uid]);
          await conn.query(
            'INSERT IGNORE INTO conversation_participants (conversation_id, user_id) VALUES ?',
            [insertVals]
          );
        }
        await conn.commit();
        return res.json({ conversation: existing });
      }

      // Create group conversation
      const groupName = `Team Chat: ${proposal.title}`.substring(0, 150);
      const [result] = await conn.query(
        'INSERT INTO conversations (type, proposal_id, name, created_by) VALUES (?, ?, ?, ?)',
        ['proposal_group', proposalId, groupName, userId]
      );
      const convId = result.insertId;


      // Insert all participants
      const convValues = participantValues.map(([uid]) => [convId, uid]);
      if (convValues.length > 0) {
        await conn.query(
          'INSERT IGNORE INTO conversation_participants (conversation_id, user_id) VALUES ?',
          [convValues]
        );
      }


      await conn.commit();
      return res.status(201).json({ conversation: { id: convId, type: 'proposal_group', name: groupName } });
    }

  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/chat/conversations/:id/messages
// Paginated message history (newest first, scroll up for older)
// Query: ?before=<messageId>&limit=30
// ─────────────────────────────────────────────────────────────────────────────
router.get('/conversations/:id/messages', async (req, res, next) => {
  try {
    const userId = req.user.id;
    const convId = req.params.id;
    const limit  = Math.min(parseInt(req.query.limit) || 30, 100);
    const before = req.query.before ? parseInt(req.query.before) : null;

    // Verify participation
    const [part] = await db.query(
      'SELECT id FROM conversation_participants WHERE conversation_id = ? AND user_id = ?',
      [convId, userId]
    );
    if (part.length === 0) return res.status(403).json({ error: 'Access denied.' });

    const params = [convId];
    let whereClause = 'WHERE m.conversation_id = ? AND m.is_deleted = 0';
    if (before) {
      whereClause += ' AND m.id < ?';
      params.push(before);
    }

    const [messages] = await db.query(
      `SELECT
         m.id, m.conversation_id, m.sender_id, m.content, m.created_at,
         COALESCE(i.first_name, u.role) AS first_name, i.last_name, i.photo
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       LEFT JOIN faculty i ON u.id = i.user_id
       ${whereClause}
       ORDER BY m.created_at DESC
       LIMIT ?`,
      [...params, limit]
    );

    // Fetch attachments for these messages
    let attachments = [];
    if (messages.length > 0) {
      const ids = messages.map(m => m.id);
      [attachments] = await db.query(
        'SELECT * FROM message_attachments WHERE message_id IN (?)',
        [ids]
      );
    }

    // Group attachments by message_id
    const attachMap = {};
    attachments.forEach(a => {
      if (!attachMap[a.message_id]) attachMap[a.message_id] = [];
      attachMap[a.message_id].push(a);
    });

    const result = messages.reverse().map(m => ({
      ...m,
      attachments: attachMap[m.id] || [],
    }));

    res.json({ messages: result, hasMore: messages.length === limit });
  } catch (err) { next(err); }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/chat/conversations/:id/messages
// Send a message with optional file attachments (REST fallback for file uploads)
// Body: { content }  multipart/form-data with optional files[]
// ─────────────────────────────────────────────────────────────────────────────
router.post('/conversations/:id/messages', upload.array('files', 5), async (req, res, next) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const userId  = req.user.id;
    const convId  = req.params.id;
    // Sanitize content to prevent stored XSS — mirrors the sanitization the
    // socket 'send_message' handler applies (this REST path bypasses the
    // global sanitizeInput middleware since it parses multipart bodies).
    const rawContent = (req.body.content || '').trim();
    const content = rawContent
      ? xss(rawContent, { whiteList: {}, stripIgnoreTag: true, stripIgnoreTagBody: ['script'] })
      : '';
    const files   = req.files || [];

    // Validate magic bytes to prevent spoofed MIME types
    for (const file of files) {
      if (!validateMagicBytes(file.path, file.mimetype)) {
        try { fs.unlinkSync(file.path); } catch { /* ignore */ }
        await conn.rollback();
        conn.release();
        return res.status(400).json({ error: `File "${file.originalname}" has invalid content. Upload rejected.` });
      }
    }

    if (!content && files.length === 0) {
      await conn.rollback();
      conn.release();
      return res.status(400).json({ error: 'Message must have content or at least one attachment.' });
    }

    // Verify participation
    const [part] = await conn.query(
      'SELECT id FROM conversation_participants WHERE conversation_id = ? AND user_id = ?',
      [convId, userId]
    );
    if (part.length === 0) {
      await conn.rollback();
      conn.release();
      return res.status(403).json({ error: 'Access denied.' });
    }

    // Insert message
    const [result] = await conn.query(
      'INSERT INTO messages (conversation_id, sender_id, content) VALUES (?, ?, ?)',
      [convId, userId, content || '']
    );
    const messageId = result.insertId;

    // Insert attachments
    const attachmentRows = [];
    for (const file of files) {
      await conn.query(
        'INSERT INTO message_attachments (message_id, file_name, file_path, file_size, mime_type) VALUES (?, ?, ?, ?, ?)',
        [messageId, file.originalname, `chat/${file.filename}`, file.size, file.mimetype]
      );
      attachmentRows.push({
        file_name: file.originalname,
        file_path: `chat/${file.filename}`,
        file_size: file.size,
        mime_type: file.mimetype,
      });
    }

    // Touch conversation
    await conn.query('UPDATE conversations SET updated_at = NOW() WHERE id = ?', [convId]);

    // Fetch saved message with sender info
    const [[message]] = await conn.query(
      `SELECT m.*, COALESCE(i.first_name, u.role) AS first_name, i.last_name, i.photo
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       LEFT JOIN faculty i ON u.id = i.user_id
       WHERE m.id = ?`,
      [messageId]
    );

    await conn.commit();
    conn.release();

    // Broadcast via Socket.IO if available
    const io = req.app.get('io');
    if (io) {
      io.to(`conv_${convId}`).emit('new_message', { ...message, attachments: attachmentRows });
    }

    res.status(201).json({ message: { ...message, attachments: attachmentRows } });
  } catch (err) {
    await conn.rollback();
    conn.release();
    next(err);
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// PATCH /api/chat/conversations/:id/read
// Mark all messages in a conversation as read for the current user
// ─────────────────────────────────────────────────────────────────────────────
router.patch('/conversations/:id/read', async (req, res, next) => {
  try {
    await db.query(
      'UPDATE conversation_participants SET last_read_at = NOW() WHERE conversation_id = ? AND user_id = ?',
      [req.params.id, req.user.id]
    );
    res.json({ success: true });
  } catch (err) { next(err); }
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/chat/conversations/:id/participants
// List participants in a conversation
// ─────────────────────────────────────────────────────────────────────────────
router.get('/conversations/:id/participants', async (req, res, next) => {
  try {
    const userId = req.user.id;
    const convId = req.params.id;

    const [part] = await db.query(
      'SELECT id FROM conversation_participants WHERE conversation_id = ? AND user_id = ?',
      [convId, userId]
    );
    if (part.length === 0) return res.status(403).json({ error: 'Access denied.' });

    const [participants] = await db.query(
      `SELECT u.id, u.role,
              COALESCE(i.first_name, u.role) AS first_name,
              COALESCE(i.last_name, '')       AS last_name,
              i.photo,
              cp.joined_at, cp.last_read_at
       FROM conversation_participants cp
       JOIN users u ON u.id = cp.user_id
       LEFT JOIN faculty i ON u.id = i.user_id
       WHERE cp.conversation_id = ?
       ORDER BY i.first_name, i.last_name`,
      [convId]
    );
    res.json({ participants });
  } catch (err) { next(err); }
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/chat/conversations/:id/participants
// Add a participant to a group conversation (admin/coordinator only)
// Body: { userId }
// ─────────────────────────────────────────────────────────────────────────────
router.post('/conversations/:id/participants', async (req, res, next) => {
  try {
    const requester = req.user;
    if (!['admin', 'coordinator'].includes(requester.role)) {
      return res.status(403).json({ error: 'Only admins or coordinators can add participants.' });
    }

    // Being a manager is not membership. Without this check either role could
    // add themselves to any proposal group chat and read its whole history.
    const [ownMembership] = await db.query(
      'SELECT id FROM conversation_participants WHERE conversation_id = ? AND user_id = ?',
      [req.params.id, requester.id]
    );
    if (ownMembership.length === 0) {
      return res.status(403).json({ error: 'You can only add participants to a conversation you are part of.' });
    }

    // Accept single userId or array of userIds
    const raw = req.body.userIds || (req.body.userId ? [req.body.userId] : []);
    const userIds = [...new Set(raw.map(Number).filter(n => !isNaN(n) && n > 0))];
    if (userIds.length === 0) return res.status(400).json({ error: 'At least one userId is required.' });

    // Verify it's a group chat
    const [[conv]] = await db.query(
      'SELECT type FROM conversations WHERE id = ?', [req.params.id]
    );
    if (!conv) return res.status(404).json({ error: 'Conversation not found.' });
    if (conv.type !== 'proposal_group') {
      return res.status(400).json({ error: 'Can only add participants to group conversations.' });
    }

    // Validate users exist and are active
    const [validUsers] = await db.query(
      `SELECT u.id,
              COALESCE(i.first_name, u.role) AS first_name,
              COALESCE(i.last_name, '')       AS last_name,
              u.role, i.photo
       FROM users u
       LEFT JOIN faculty i ON u.id = i.user_id
       WHERE u.id IN (?) AND u.is_active = 1 AND u.deleted_at IS NULL`,
      [userIds]
    );

    if (validUsers.length === 0) return res.status(400).json({ error: 'No valid users found.' });

    // Bulk insert (INSERT IGNORE skips already-participants)
    const values = validUsers.map(u => [req.params.id, u.id]);
    await db.query(
      'INSERT IGNORE INTO conversation_participants (conversation_id, user_id) VALUES ?',
      [values]
    );

    res.json({ success: true, added: validUsers });
  } catch (err) { next(err); }
});


// ─────────────────────────────────────────────────────────────────────────────
// GET /api/chat/users
// List all users the logged-in user can start a direct chat with
// ─────────────────────────────────────────────────────────────────────────────
router.get('/users', async (req, res, next) => {
  try {
    const [users] = await db.query(
      `SELECT u.id, i.first_name, i.last_name, u.role, i.photo
       FROM users u
       LEFT JOIN faculty i ON u.id = i.user_id
       WHERE u.id != ? AND u.is_active = 1 AND u.deleted_at IS NULL
       ORDER BY i.first_name, i.last_name, u.email`,
      [req.user.id]
    );
    // If some users (like admins) don't have an instructor record, fallback to their email or role
    const formattedUsers = users.map(u => ({
      id: u.id,
      first_name: u.first_name || (u.role === 'admin' ? 'Admin' : 'User'),
      last_name: u.last_name || '',
      role: u.role,
      photo: u.photo
    }));
    res.json({ users: formattedUsers });
  } catch (err) { next(err); }
});

module.exports = router;
