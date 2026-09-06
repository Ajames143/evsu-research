const chatRepository = require('../repositories/chatRepository');
const xss = require('xss');

/**
 * Maximum allowed length for a single chat message (characters).
 * Prevents DoS via oversized payloads crashing the DB or consuming memory.
 */
const MAX_MESSAGE_LENGTH = 4000;

/**
 * Per-event rate limits (fixed window). The HTTP rate limiter does not cover
 * the WebSocket transport, so without this a socket can emit send_message /
 * typing / stop_typing in a tight loop with no frequency cap at all.
 */
const RATE_LIMITS = {
  send_message: { max: 15, windowMs: 10000 },
  typing: { max: 30, windowMs: 10000 },
  stop_typing: { max: 30, windowMs: 10000 },
};

/**
 * Returns true if `socket` has exceeded the fixed-window limit for `event`.
 * State is stored directly on the socket, so it is discarded on disconnect.
 */
function isRateLimited(socket, event) {
  const limit = RATE_LIMITS[event];
  const now = Date.now();
  if (!socket._rateState) socket._rateState = new Map();
  const state = socket._rateState.get(event) || { count: 0, windowStart: now };
  if (now - state.windowStart > limit.windowMs) {
    state.count = 0;
    state.windowStart = now;
  }
  state.count += 1;
  socket._rateState.set(event, state);
  return state.count > limit.max;
}

/**
 * In-memory map of online users.
 * Key: userId (string), Value: Set of socket IDs (a user can have multiple tabs)
 */
const onlineUsers = new Map();

/**
 * Mark a user as online and broadcast the update.
 */
function setOnline(io, userId, socketId) {
  if (!onlineUsers.has(userId)) onlineUsers.set(userId, new Set());
  // Record THIS socket. Without it the set stayed empty, so the first
  // disconnect from any tab found size === 0 and dropped the user entirely.
  onlineUsers.get(userId).add(socketId);
  io.emit('online_users', getOnlineList());
}

/**
 * Remove a socket from the user's online set.
 * If no sockets remain, user is considered offline.
 */
function setOffline(io, userId, socketId) {
  const sockets = onlineUsers.get(userId);
  if (sockets) {
    sockets.delete(socketId);
    if (sockets.size === 0) onlineUsers.delete(userId);
  }
  io.emit('online_users', getOnlineList());
}

/**
 * Get array of online user IDs.
 */
function getOnlineList() {
  return [...onlineUsers.keys()].map(Number);
}

/**
 * Register all Socket.IO event handlers for a connected socket.
 */
function registerHandlers(io, socket) {
  const userId = socket.user.id;
  const userLabel = `${socket.user.first_name || ''} ${socket.user.last_name || ''}`.trim() || 'User';

  // ── Online / Offline ───────────────────────────────────────────────────────
  setOnline(io, String(userId), socket.id);
  // Send current online list to the newly connected user
  socket.emit('online_users', getOnlineList());

  // Personal room for this user — lets any server-side code (e.g.
  // NotificationService) push a live event to all of this user's open tabs.
  socket.join(`user_${userId}`);

  // Shared room for roles that monitor proposals across all faculty (not
  // just their own) — lets proposals.js push a lightweight refetch signal to
  // every admin/coordinator/director dashboard without a per-user room.
  if (['admin', 'coordinator', 'director'].includes(socket.user.role)) {
    socket.join('role:monitors');
  }

  socket.on('disconnect', () => {
    setOffline(io, String(userId), socket.id);
  });

  // ── Join a conversation room ───────────────────────────────────────────────
  socket.on('join_conversation', async ({ conversationId }) => {
    if (!conversationId) return;
    try {
      // Verify this user is actually a participant
      const participation = await chatRepository.findParticipation(conversationId, userId);
      if (!participation) {
        socket.emit('error', { message: 'You are not a participant of this conversation.' });
        return;
      }
      socket.join(`conv_${conversationId}`);
    } catch (err) {
      socket.emit('error', { message: 'Failed to join conversation.' });
    }
  });

  // ── Leave a conversation room ──────────────────────────────────────────────
  socket.on('leave_conversation', ({ conversationId }) => {
    if (conversationId) socket.leave(`conv_${conversationId}`);
  });

  // ── Send a message ─────────────────────────────────────────────────────────
  socket.on('send_message', async ({ conversationId, content }) => {
    if (!conversationId || !content?.trim()) return;

    if (isRateLimited(socket, 'send_message')) {
      socket.emit('error', { message: 'You are sending messages too fast. Please slow down.' });
      return;
    }

    // Reject oversized messages
    if (content.trim().length > MAX_MESSAGE_LENGTH) {
      socket.emit('error', { message: `Message too long. Maximum ${MAX_MESSAGE_LENGTH} characters allowed.` });
      return;
    }

    try {
      // Verify participation
      const participation = await chatRepository.findParticipation(conversationId, userId);
      if (!participation) {
        socket.emit('error', { message: 'Not a participant.' });
        return;
      }

      // Sanitize content to prevent stored XSS (H-4 fix)
      const sanitized = xss(content.trim(), {
        whiteList: {},     // strip ALL HTML tags
        stripIgnoreTag: true,
        stripIgnoreTagBody: ['script'],
      });

      // Insert message
      const messageId = await chatRepository.createMessage({
        convId: conversationId, senderId: userId, content: sanitized,
      });

      // Touch conversation updated_at so it sorts to top in list
      await chatRepository.touchConversation(conversationId);

      // Fetch the saved message with sender info
      const message = await chatRepository.findMessageWithSender(messageId);

      // Broadcast to everyone in the room (including sender)
      io.to(`conv_${conversationId}`).emit('new_message', {
        ...message,
        attachments: [],
      });
    } catch (err) {
      socket.emit('error', { message: 'Failed to send message.' });
    }
  });

  // ── Typing indicators ──────────────────────────────────────────────────────
  // Both events verify participation before broadcasting. Without this check
  // any authenticated socket could spam typing indicators into conversations
  // they are not a member of (spoofing / enumeration vector).
  socket.on('typing', async ({ conversationId }) => {
    if (!conversationId || isRateLimited(socket, 'typing')) return;
    try {
      const participation = await chatRepository.findParticipation(conversationId, userId);
      if (!participation) return; // silently drop — don't leak existence
      socket.to(`conv_${conversationId}`).emit('user_typing', {
        conversationId,
        userId,
        name: userLabel,
      });
    } catch { /* silent — typing indicators are best-effort */ }
  });

  socket.on('stop_typing', async ({ conversationId }) => {
    if (!conversationId || isRateLimited(socket, 'stop_typing')) return;
    try {
      const participation = await chatRepository.findParticipation(conversationId, userId);
      if (!participation) return;
      socket.to(`conv_${conversationId}`).emit('user_stop_typing', {
        conversationId,
        userId,
      });
    } catch { /* silent */ }
  });

  // ── Mark conversation as read ──────────────────────────────────────────────
  socket.on('mark_read', async ({ conversationId }) => {
    if (!conversationId) return;
    try {
      await chatRepository.markRead(conversationId, userId);
    } catch { /* silent */ }
  });
}

module.exports = { registerHandlers, getOnlineList };
