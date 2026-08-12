import api from './axios.js';

/**
 * chatService
 * All API calls related to the chat feature.
 */
const chatService = {
  /** List all conversations for the current user */
  getConversations: () => api.get('/chat/conversations'),

  /** Get paginated messages for a conversation */
  getMessages: (convId, params = {}) =>
    api.get(`/chat/conversations/${convId}/messages`, { params }),

  /** Send a message (text or FormData with files) */
  sendMessage: (convId, data) => {
    const isFormData = data instanceof FormData;
    return api.post(`/chat/conversations/${convId}/messages`, data, {
      headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : {},
    });
  },

  /** Mark all messages in a conversation as read */
  markRead: (convId) => api.patch(`/chat/conversations/${convId}/read`),

  /** Get participant list for a conversation */
  getParticipants: (convId) => api.get(`/chat/conversations/${convId}/participants`),

  /** Get all users available for direct chat */
  getUsers: () => api.get('/chat/users'),

  /** Create a new direct or group conversation */
  createConversation: (data) => api.post('/chat/conversations', data),
};

export default chatService;
