const router = require('express').Router();
const { verifyToken } = require('../middleware/auth');
const { uploadAttachments } = require('../middleware/chatUpload');
const ChatController = require('../controllers/chatController');

/**
 * Chat routes.
 *
 * Messaging runs over Socket.IO; these endpoints cover history, conversation
 * management, and the file uploads the socket cannot carry. Access is by
 * participation in the conversation, checked in the service.
 */
router.use(verifyToken);

router.get('/conversations',  ChatController.listConversations);
router.post('/conversations', ChatController.createConversation);

router.get('/conversations/:id/messages',  ChatController.listMessages);
router.post('/conversations/:id/messages', uploadAttachments, ChatController.sendMessage);

router.patch('/conversations/:id/read', ChatController.markRead);

router.get('/conversations/:id/participants',  ChatController.listParticipants);
router.post('/conversations/:id/participants', ChatController.addParticipants);

router.get('/users', ChatController.listUsers);

module.exports = router;
