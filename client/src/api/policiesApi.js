import api from './axios';

export const policiesApi = {
  list: (params) => api.get('/policies', { params }),
  find: (id) => api.get(`/policies/${id}`),
  create: (body) => api.post('/policies', body),
  update: (id, body) => api.put(`/policies/${id}`, body),
  remove: (id) => api.delete(`/policies/${id}`),
};

export default policiesApi;
