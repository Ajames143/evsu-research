import api from './axios';

export const publicationsApi = {
  list: (params) => api.get('/publications', { params }),
  create: (payload) => api.post('/publications', payload),
  update: (id, payload) => api.patch(`/publications/${id}`, payload),
  remove: (id) => api.delete(`/publications/${id}`),
  uploadDocument: (id, formData) =>
    api.post(`/publications/${id}/document`, formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  removeDocument: (id) => api.delete(`/publications/${id}/document`),
};

export default publicationsApi;
