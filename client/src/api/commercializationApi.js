import api from './axios';

export const commercializationApi = {
  list: (params) => api.get('/commercialization', { params }),
  create: (form) => api.post('/commercialization', form),
  update: (id, form) => api.patch(`/commercialization/${id}`, form),
  remove: (id) => api.delete(`/commercialization/${id}`),
};

export default commercializationApi;
