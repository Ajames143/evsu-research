import api from './axios';

export const authorsApi = {
  forProposal: (proposalId) => api.get(`/authors/proposal/${proposalId}`),
  add: (proposalId, form) => api.post(`/authors/proposal/${proposalId}`, form),
  reorder: (proposalId, orderedIds) => api.put(`/authors/proposal/${proposalId}/order`, { order: orderedIds }),
  promoteToLead: (authorId) => api.patch(`/authors/${authorId}`, { author_role: 'lead' }),
  update: (authorId, body) => api.patch(`/authors/${authorId}`, body),
  remove: (authorId) => api.delete(`/authors/${authorId}`),
};

export default authorsApi;
