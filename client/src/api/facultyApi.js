import api from './axios';

export const facultyApi = {
  list: (params, signal) => api.get('/faculty', { params, signal }),
  departments: () => api.get('/faculty/meta/departments'),
  find: (id) => api.get(`/faculty/${id}`),
  create: (form) => api.post('/faculty', form),
  update: (id, form) => api.patch(`/faculty/${id}`, form),
};

export default facultyApi;
