import api from './axios';

export const certificatesApi = {
  list: (params) => api.get('/certificates', { params }),
  pendingCount: () => api.get('/certificates/pending-count'),
  byPublication: (pubId) => api.get(`/certificates/publication/${pubId}`),
  getById: (id) => api.get(`/certificates/${id}`),
  render: (id) => api.get(`/certificates/${id}/render`),
  request: (payload) => api.post('/certificates/request', payload),
  approve: (id, payload) => api.post(`/certificates/${id}/approve`, payload),
  markReady: (id, payload) => api.post(`/certificates/${id}/ready`, payload),
  reject: (id, payload) => api.post(`/certificates/${id}/reject`, payload),
  remove: (id) => api.delete(`/certificates/${id}`),
  getSettings: () => api.get('/certificates/settings'),
  updateSettings: (payload) => api.put('/certificates/settings', payload),
  uploadTemplate: (type, formData) =>
    api.post(`/certificates/template/${type}`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  clearTemplate: (type) => api.delete(`/certificates/template/${type}`),
};

export default certificatesApi;
