import api from './axios';

export const ethicsApi = {
  queue: (params) => api.get('/ethics', { params }),
  committeeMembers: () => api.get('/ethics/members'),
  assign: (proposalId, body) => api.post(`/ethics/${proposalId}/assignments`, body),
  find: (proposalId) => api.get(`/ethics/${proposalId}`),
  submit: (proposalId, protocolNumber) => api.post(`/ethics/${proposalId}/submit`, { protocol_number: protocolNumber }),
  decide: (proposalId, form) => api.patch(`/ethics/${proposalId}/decision`, form),
};

export default ethicsApi;
