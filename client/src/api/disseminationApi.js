import api from './axios';

export const disseminationApi = {
  list: (params) => api.get('/dissemination', { params }),
  create: (payload) => api.post('/dissemination', payload),
  update: (id, payload) => api.patch(`/dissemination/${id}`, payload),
  remove: (id) => api.delete(`/dissemination/${id}`),
  uploadDocuments: (id, formData) =>
    api.post(`/dissemination/${id}/documents`, formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  removeDocument: (id, docId) => api.delete(`/dissemination/${id}/documents/${docId}`),
};

export default disseminationApi;
