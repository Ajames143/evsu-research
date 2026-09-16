import api from './axios';

export const updateCyclesApi = {
  list: () => api.get('/update-cycles'),
  create: (payload) => api.post('/update-cycles', payload),
  update: (id, payload) => api.patch(`/update-cycles/${id}`, payload),
  close: (id) => api.post(`/update-cycles/${id}/close`),
  roster: (id, params) => api.get(`/update-cycles/${id}/roster`, { params }),
  mine: () => api.get('/update-cycles/mine'),
  confirm: (type, id, payload) => api.post(`/update-cycles/mine/records/${type}/${id}`, payload),
  submit: (payload) => api.post('/update-cycles/mine/submit', payload),
};

export default updateCyclesApi;
