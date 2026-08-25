const { BaseRepository } = require('../data/BaseRepository');

/** Conversations, participants, messages and attachments. */
class ChatRepository extends BaseRepository {
  constructor() {
    super('conversations');
  }

  /**
   * Every conversation this user is in, with its last message and unread count.
   *
   * The other-participant columns are aggregated with MIN so GROUP BY c.id
   * collapses the several rows a group chat produces.
   */
  findConversationsForUser(userId) {
    return this.rows(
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
         -- Unread count. Messages you sent are never unread to you.
         (SELECT COUNT(*) FROM messages m
          WHERE m.conversation_id = c.id
            AND m.is_deleted = 0
            AND m.sender_id <> ?
            AND (cp2.last_read_at IS NULL OR m.created_at > cp2.last_read_at)
         ) AS unread_count,
         -- For direct chats: the other participant's info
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
  }

  findActiveUser(userId, conn) {
    return this.row(
      'SELECT id FROM users WHERE id = ? AND is_active = 1 AND deleted_at IS NULL',
      [userId],
      conn
    );
  }

  /**
   * Serialises concurrent "start chat" requests for one pair of users, so two
   * simultaneous clicks cannot both pass the existence check below and each
   * create their own duplicate conversation.
   */
  async acquireLock(key, seconds, conn) {
    const row = await this.row('SELECT GET_LOCK(?, ?) AS got', [key, seconds], conn);
    return !!row.got;
  }

  releaseLock(key, conn) {
    return this.run('SELECT RELEASE_LOCK(?)', [key], conn);
  }

  findDirectConversation(userId, otherUserId, conn) {
    return this.row(
      `SELECT c.id FROM conversations c
       JOIN conversation_participants cp1 ON cp1.conversation_id = c.id AND cp1.user_id = ?
       JOIN conversation_participants cp2 ON cp2.conversation_id = c.id AND cp2.user_id = ?
       WHERE c.type = 'direct'
       LIMIT 1`,
      [userId, otherUserId],
      conn
    );
  }

  async createDirectConversation(userId, targetUserId, conn) {
    const result = await this.run(
      'INSERT INTO conversations (type, created_by) VALUES (?, ?)',
      ['direct', userId],
      conn
    );
    const convId = result.insertId;
    await this.run(
      'INSERT INTO conversation_participants (conversation_id, user_id) VALUES (?, ?), (?, ?)',
      [convId, userId, convId, targetUserId],
      conn
    );
    return convId;
  }

  /** The proposal and its lead researcher's account, in one read. */
  findProposalWithLead(proposalId, conn) {
    return this.row(
      `SELECT rp.id, rp.instructor_id, rp.title, i.user_id AS lead_user_id
       FROM research_proposals rp
       JOIN faculty i ON i.id = rp.instructor_id
       WHERE rp.id = ?`,
      [proposalId],
      conn
    );
  }

  findAuthorship(proposalId, instructorId, conn) {
    return this.row(
      'SELECT id FROM submission_authors WHERE proposal_id = ? AND instructor_id = ?',
      [proposalId, instructorId],
      conn
    );
  }

  findActiveUsersIn(ids, conn) {
    return this.rows(
      'SELECT id FROM users WHERE id IN (?) AND is_active = 1 AND deleted_at IS NULL',
      [ids],
      conn
    );
  }

  findCoAuthorUserIds(proposalId, conn) {
    return this.rows(
      `SELECT i.user_id FROM submission_authors sa
       JOIN faculty i ON i.id = sa.instructor_id
       WHERE sa.proposal_id = ? AND i.user_id IS NOT NULL`,
      [proposalId],
      conn
    );
  }

  findGroupConversation(proposalId, conn) {
    return this.row(
      'SELECT id FROM conversations WHERE type = ? AND proposal_id = ? LIMIT 1',
      ['proposal_group', proposalId],
      conn
    );
  }

  async createGroupConversation({ proposalId, name, createdBy }, conn) {
    const result = await this.run(
      'INSERT INTO conversations (type, proposal_id, name, created_by) VALUES (?, ?, ?, ?)',
      ['proposal_group', proposalId, name, createdBy],
      conn
    );
    return result.insertId;
  }

  /** INSERT IGNORE skips anyone already in the conversation. */
  addParticipants(convId, userIds, conn) {
    return this.run(
      'INSERT IGNORE INTO conversation_participants (conversation_id, user_id) VALUES ?',
      [userIds.map(uid => [convId, uid])],
      conn
    );
  }

  findParticipation(convId, userId, conn) {
    return this.row(
      'SELECT id FROM conversation_participants WHERE conversation_id = ? AND user_id = ?',
      [convId, userId],
      conn
    );
  }

  findConversationType(convId) {
    return this.row('SELECT type FROM conversations WHERE id = ?', [convId]);
  }

  findParticipants(convId) {
    return this.rows(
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
  }

  findAddableUsers(userIds) {
    return this.rows(
      `SELECT u.id,
              COALESCE(i.first_name, u.role) AS first_name,
              COALESCE(i.last_name, '')       AS last_name,
              u.role, i.photo
       FROM users u
       LEFT JOIN faculty i ON u.id = i.user_id
       WHERE u.id IN (?) AND u.is_active = 1 AND u.deleted_at IS NULL`,
      [userIds]
    );
  }

  markRead(convId, userId) {
    return this.run(
      'UPDATE conversation_participants SET last_read_at = NOW() WHERE conversation_id = ? AND user_id = ?',
      [convId, userId]
    );
  }

  // ── Messages ──────────────────────────────────────────────────────────────

  findMessages(whereClause, params, limit) {
    return this.rows(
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
  }

  findAttachments(messageIds) {
    return this.rows('SELECT * FROM message_attachments WHERE message_id IN (?)', [messageIds]);
  }

  async createMessage({ convId, senderId, content }, conn) {
    const result = await this.run(
      'INSERT INTO messages (conversation_id, sender_id, content) VALUES (?, ?, ?)',
      [convId, senderId, content],
      conn
    );
    return result.insertId;
  }

  createAttachment({ messageId, fileName, filePath, fileSize, mimeType }, conn) {
    return this.run(
      'INSERT INTO message_attachments (message_id, file_name, file_path, file_size, mime_type) VALUES (?, ?, ?, ?, ?)',
      [messageId, fileName, filePath, fileSize, mimeType],
      conn
    );
  }

  touchConversation(convId, conn) {
    return this.run('UPDATE conversations SET updated_at = NOW() WHERE id = ?', [convId], conn);
  }

  findMessageWithSender(messageId, conn) {
    return this.row(
      `SELECT m.*, COALESCE(i.first_name, u.role) AS first_name, i.last_name, i.photo
       FROM messages m
       JOIN users u ON u.id = m.sender_id
       LEFT JOIN faculty i ON u.id = i.user_id
       WHERE m.id = ?`,
      [messageId],
      conn
    );
  }

  /** Everyone this user could start a direct chat with. */
  findChattableUsers(userId) {
    return this.rows(
      `SELECT u.id, i.first_name, i.last_name, u.role, i.photo
       FROM users u
       LEFT JOIN faculty i ON u.id = i.user_id
       WHERE u.id != ? AND u.is_active = 1 AND u.deleted_at IS NULL
       ORDER BY i.first_name, i.last_name, u.email`,
      [userId]
    );
  }
}

module.exports = new ChatRepository();
