import api from './axios';

export const proposalsApi = {
  list: (params) => api.get('/proposals', { params }),
  // analytics / filterOptions / export take the same filter params as list().
  analytics: (params) => api.get('/proposals/analytics', { params }),
  filterOptions: () => api.get('/proposals/filter-options'),
  exportBlob: (params) => api.get('/proposals/export', { params, responseType: 'blob' }),
  presenters: () => api.get('/proposals/meta/presenters'),
  documents: (params) => api.get('/proposals/documents', { params }),
  find: (id) => api.get(`/proposals/${id}`),
  create: (formData) => api.post('/proposals', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  update: (id, body) => api.put(`/proposals/${id}`, body),
  submit: (id) => api.patch(`/proposals/${id}/submit`),
  updateFlags: (id, body) => api.patch(`/proposals/${id}/flags`, body),
  changeStatus: (id, action, comments) => api.patch(`/proposals/${id}/status`, { action, comments }),
  remove: (id) => api.delete(`/proposals/${id}`),
};

export default proposalsApi;
