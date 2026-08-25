const xss = require('xss');
const chat = require('../repositories/chatRepository');
const { withTransaction } = require('../data/transaction');
const { storedPathFor } = require('../middleware/chatUpload');
const { validateMagicBytes } = require('../middleware/upload');
const { removeFile } = require('../infrastructure/fileStore');
const { AppError, BadRequestError, ForbiddenError, NotFoundError } = require('../core/AppError');
const { isManager } = require('../utils/scope');

const CONVERSATION_TYPES = ['direct', 'proposal_group'];

const DEFAULT_MESSAGE_LIMIT = 30;
const MAX_MESSAGE_LIMIT     = 100;

/** How long to wait for the per-pair lock before giving up. */
const LOCK_TIMEOUT_SECONDS = 10;

const MAX_GROUP_NAME_LENGTH = 150;

/**
 * Strip markup from message content.
 *
 * Mirrors what the socket 'send_message' handler applies: the REST path parses
 * multipart bodies and so bypasses the global sanitizeInput middleware.
 */
function sanitize(raw) {
  const trimmed = (raw || '').trim();
  return trimmed
    ? xss(trimmed, { whiteList: {}, stripIgnoreTag: true, stripIgnoreTagBody: ['script'] })
    : '';
}

/** Throws unless this user is in the conversation. */
async function assertParticipant(convId, userId, conn) {
  const participation = await chat.findParticipation(convId, userId, conn);
  if (!participation) throw new ForbiddenError('Access denied.');
}

/** The lock key for one pair of users, stable regardless of who starts the chat. */
function directLockKey(userId, targetUserId) {
  const [low, high] = [userId, targetUserId].sort((a, b) => a - b);
  return `direct_conv_${low}_${high}`;
}

const ChatService = {
  listConversations(userId) {
    return chat.findConversationsForUser(userId);
  },

  /** Create (or return) a conversation of the requested kind. */
  async createConversation(body, user) {
    if (!CONVERSATION_TYPES.includes(body.type)) throw new BadRequestError('Invalid conversation type.');

    return body.type === 'direct'
      ? this.createDirectConversation(body, user)
      : this.createGroupConversation(body, user);
  },

  async createDirectConversation({ targetUserId }, user) {
    if (!targetUserId) throw new BadRequestError('targetUserId is required for direct chat.');
    if (Number(targetUserId) === user.id) throw new BadRequestError('Cannot message yourself.');

    return withTransaction(async (conn) => {
      // Confirm the target is a real, live account before creating a
      // conversation with them.
      const target = await chat.findActiveUser(Number(targetUserId), conn);
      if (!target) throw new NotFoundError('That user is not available for messaging.');

      const lockKey = directLockKey(user.id, Number(targetUserId));
      if (!await chat.acquireLock(lockKey, LOCK_TIMEOUT_SECONDS, conn)) {
        throw new AppError('Please try again.', 409);
      }

      try {
        const existing = await chat.findDirectConversation(user.id, targetUserId, conn);
        if (existing) return { conversation: existing, created: false };

        const convId = await chat.createDirectConversation(user.id, targetUserId, conn);
        return { conversation: { id: convId, type: 'direct' }, created: true };
      } finally {
        await chat.releaseLock(lockKey, conn);
      }
    });
  },

  async createGroupConversation({ proposalId, participantIds }, user) {
    if (!proposalId) throw new BadRequestError('proposalId is required for group chat.');

    return withTransaction(async (conn) => {
      const proposal = await chat.findProposalWithLead(proposalId, conn);
      if (!proposal) throw new NotFoundError('Proposal not found.');

      const isOwner = user.instructor_id === proposal.instructor_id;
      const authorship = await chat.findAuthorship(proposalId, user.instructor_id || -1, conn);

      if (!isManager(user) && !isOwner && !authorship) {
        throw new ForbiddenError('You are not authorized to create a group chat for this proposal.');
      }

      // The roster always includes the caller and the lead researcher; beyond
      // that, an explicit selection wins, and otherwise every co-author joins.
      const participants = new Set([user.id, proposal.lead_user_id].filter(Boolean));

      if (Array.isArray(participantIds) && participantIds.length > 0) {
        const safeIds = participantIds.map(Number).filter(n => !Number.isNaN(n) && n > 0);
        if (safeIds.length > 0) {
          const validUsers = await chat.findActiveUsersIn(safeIds, conn);
          validUsers.forEach(u => participants.add(u.id));
        }
      } else {
        const coAuthors = await chat.findCoAuthorUserIds(proposalId, conn);
        coAuthors.forEach(r => participants.add(r.user_id));
      }

      const participantIdList = [...participants].filter(Boolean);

      const existing = await chat.findGroupConversation(proposalId, conn);
      if (existing) {
        if (participantIdList.length > 0) {
          await chat.addParticipants(existing.id, participantIdList, conn);
        }
        return { conversation: existing, created: false };
      }

      const name = `Team Chat: ${proposal.title}`.substring(0, MAX_GROUP_NAME_LENGTH);
      const convId = await chat.createGroupConversation({ proposalId, name, createdBy: user.id }, conn);

      if (participantIdList.length > 0) {
        await chat.addParticipants(convId, participantIdList, conn);
      }

      return { conversation: { id: convId, type: 'proposal_group', name }, created: true };
    });
  },

  /** Paginated history, oldest-first within the page (scroll up for older). */
  async listMessages(convId, user, query) {
    await assertParticipant(convId, user.id);

    const limit  = Math.min(parseInt(query.limit, 10) || DEFAULT_MESSAGE_LIMIT, MAX_MESSAGE_LIMIT);
    const before = query.before ? parseInt(query.before, 10) : null;

    const params = [convId];
    let whereClause = 'WHERE m.conversation_id = ? AND m.is_deleted = 0';
    if (before) {
      whereClause += ' AND m.id < ?';
      params.push(before);
    }

    const messages = await chat.findMessages(whereClause, params, limit);

    let attachments = [];
    if (messages.length > 0) {
      attachments = await chat.findAttachments(messages.map(m => m.id));
    }

    const byMessage = {};
    for (const attachment of attachments) {
      (byMessage[attachment.message_id] ||= []).push(attachment);
    }

    return {
      messages: messages.reverse().map(m => ({ ...m, attachments: byMessage[m.id] || [] })),
      hasMore: messages.length === limit,
    };
  },

  /**
   * Send a message, with optional attachments.
   *
   * Returns the saved message so the caller can broadcast it; the REST path
   * exists as the fallback for file uploads, which the socket cannot carry.
   */
  async sendMessage(convId, { content: rawContent }, files, user) {
    // Validate magic bytes to prevent spoofed MIME types. Done before the
    // transaction so a rejected upload leaves nothing behind.
    for (const file of files) {
      if (!validateMagicBytes(file.path, file.mimetype)) {
        removeFile(file.path);
        throw new BadRequestError(`File "${file.originalname}" has invalid content. Upload rejected.`);
      }
    }

    const content = sanitize(rawContent);
    if (!content && files.length === 0) {
      throw new BadRequestError('Message must have content or at least one attachment.');
    }

    return withTransaction(async (conn) => {
      await assertParticipant(convId, user.id, conn);

      const messageId = await chat.createMessage({
        convId, senderId: user.id, content: content || '',
      }, conn);

      const attachments = [];
      for (const file of files) {
        await chat.createAttachment({
          messageId,
          fileName: file.originalname,
          filePath: storedPathFor(file.filename),
          fileSize: file.size,
          mimeType: file.mimetype,
        }, conn);
        attachments.push({
          file_name: file.originalname,
          file_path: storedPathFor(file.filename),
          file_size: file.size,
          mime_type: file.mimetype,
        });
      }

      await chat.touchConversation(convId, conn);

      const message = await chat.findMessageWithSender(messageId, conn);
      return { ...message, attachments };
    });
  },

  markRead(convId, userId) {
    return chat.markRead(convId, userId);
  },

  async listParticipants(convId, user) {
    await assertParticipant(convId, user.id);
    return chat.findParticipants(convId);
  },

  /** Add people to a group conversation. */
  async addParticipants(convId, body, user) {
    if (!isManager(user)) {
      throw new ForbiddenError('Only admins or coordinators can add participants.');
    }

    // Being a manager is not membership. Without this check either role could
    // add themselves to any proposal group chat and read its whole history.
    const ownMembership = await chat.findParticipation(convId, user.id);
    if (!ownMembership) {
      throw new ForbiddenError('You can only add participants to a conversation you are part of.');
    }

    const raw = body.userIds || (body.userId ? [body.userId] : []);
    const userIds = [...new Set(raw.map(Number).filter(n => !Number.isNaN(n) && n > 0))];
    if (userIds.length === 0) throw new BadRequestError('At least one userId is required.');

    const conversation = await chat.findConversationType(convId);
    if (!conversation) throw new NotFoundError('Conversation not found.');
    if (conversation.type !== 'proposal_group') {
      throw new BadRequestError('Can only add participants to group conversations.');
    }

    const validUsers = await chat.findAddableUsers(userIds);
    if (validUsers.length === 0) throw new BadRequestError('No valid users found.');

    await chat.addParticipants(convId, validUsers.map(u => u.id));
    return validUsers;
  },

  /**
   * Everyone the caller can start a direct chat with. Users without a faculty
   * record (an admin, say) fall back to a label derived from their role.
   */
  async listChattableUsers(userId) {
    const users = await chat.findChattableUsers(userId);

    return users.map(u => ({
      id: u.id,
      first_name: u.first_name || (u.role === 'admin' ? 'Admin' : 'User'),
      last_name: u.last_name || '',
      role: u.role,
      photo: u.photo,
    }));
  },
};

module.exports = ChatService;
