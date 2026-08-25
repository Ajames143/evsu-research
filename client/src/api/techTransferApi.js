import api from './axios';

export const techTransferApi = {
  list: (params) => api.get('/tech-transfers', { params }),
  find: (id) => api.get(`/tech-transfers/${id}`),
  create: (payload) => api.post('/tech-transfers', payload),
  update: (id, payload) => api.patch(`/tech-transfers/${id}`, payload),
  remove: (id) => api.delete(`/tech-transfers/${id}`),
};

export default techTransferApi;
