import api from './axios';

export const chatApi = {
  conversations: () => api.get('/chat/conversations'),
  startDirect: (targetUserId) => api.post('/chat/conversations', { type: 'direct', targetUserId }),
  startGroup: (proposalId, participantIds) =>
    api.post('/chat/conversations', { type: 'proposal_group', proposalId, participantIds }),
  users: () => api.get('/chat/users'),

  messages: (convId, before) =>
    api.get(`/chat/conversations/${convId}/messages`, { params: before ? { before, limit: 30 } : { limit: 30 } }),
  sendMessage: (convId, content) => api.post(`/chat/conversations/${convId}/messages`, { content }),
  sendMessageWithFiles: (convId, formData) =>
    api.post(`/chat/conversations/${convId}/messages`, formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  markRead: (convId) => api.patch(`/chat/conversations/${convId}/read`),

  participants: (convId) => api.get(`/chat/conversations/${convId}/participants`),
  addParticipants: (convId, userIds) => api.post(`/chat/conversations/${convId}/participants`, { userIds }),
};

export default chatApi;
