import api from './axios';

export const formOptionsApi = {
  list: (includeInactive = false) => api.get(includeInactive ? '/form-options?all=1' : '/form-options'),
  create: (payload) => api.post('/form-options', payload),
  update: (id, payload) => api.put(`/form-options/${id}`, payload),
  reactivate: (id) => api.put(`/form-options/${id}`, { is_active: 1 }),
  remove: (id) => api.delete(`/form-options/${id}`),
};

export default formOptionsApi;
