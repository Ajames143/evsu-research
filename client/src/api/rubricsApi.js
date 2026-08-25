import api from './axios';

export const rubricsApi = {
  list: (submissionType) => api.get('/rubrics', { params: submissionType ? { submission_type: submissionType } : {} }),
  create: (payload) => api.post('/rubrics', payload),
  update: (id, payload) => api.put(`/rubrics/${id}`, payload),
  clone: (id, name) => api.post(`/rubrics/${id}/clone`, { name }),
  activate: (id) => api.post(`/rubrics/${id}/activate`),
  deactivate: (id) => api.post(`/rubrics/${id}/deactivate`),
};

export default rubricsApi;
