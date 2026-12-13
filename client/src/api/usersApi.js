import api from './axios';

export const usersApi = {
  list: (params) => api.get('/users', { params }),
  create: (payload) => api.post('/users', payload),
  assignReviewerPapers: (id, payload) => api.post(`/users/${id}/review-assignments`, payload),
  update: (id, payload) => api.patch(`/users/${id}`, payload),
  toggleActive: (id) => api.patch(`/users/${id}/toggle`),
  remove: (id) => api.delete(`/users/${id}`),
};

export default usersApi;
