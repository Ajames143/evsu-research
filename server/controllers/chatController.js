const ChatService = require('../services/chatService');
const { handle } = require('../core/http/handlers');
const { discardAttachments } = require('../middleware/chatUpload');

const ChatController = {
  listConversations: handle(async (req, res) => {
    res.json({ conversations: await ChatService.listConversations(req.user.id) });
  }),

  createConversation: handle(async (req, res) => {
    const { conversation, created } = await ChatService.createConversation(req.body, req.user);
    res.status(created ? 201 : 200).json({ conversation });
  }),

  listMessages: handle(async (req, res) => {
    res.json(await ChatService.listMessages(req.params.id, req.user, req.query));
  }),

  sendMessage: handle(async (req, res, next) => {
    const files = req.files || [];
    try {
      const convId  = req.params.id;
      const message = await ChatService.sendMessage(convId, req.body, files, req.user);

      // Broadcast to anyone with the conversation open. The socket path handles
      // text-only messages; this REST route exists for the attachments it cannot
      // carry, so it emits the same event.
      const io = req.app.get('io');
      if (io) io.to(`conv_${convId}`).emit('new_message', message);

      res.status(201).json({ message });
    } catch (err) {
      discardAttachments(files);
      next(err);
    }
  }),

  markRead: handle(async (req, res) => {
    await ChatService.markRead(req.params.id, req.user.id);
    res.json({ success: true });
  }),

  listParticipants: handle(async (req, res) => {
    res.json({ participants: await ChatService.listParticipants(req.params.id, req.user) });
  }),

  addParticipants: handle(async (req, res) => {
    const added = await ChatService.addParticipants(req.params.id, req.body, req.user);
    res.json({ success: true, added });
  }),

  listUsers: handle(async (req, res) => {
    res.json({ users: await ChatService.listChattableUsers(req.user.id) });
  }),
};

module.exports = ChatController;
