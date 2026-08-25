import api from './axios';

export const facultyApi = {
  list: (params) => api.get('/faculty', { params }),
  departments: () => api.get('/faculty/meta/departments'),
  find: (id) => api.get(`/faculty/${id}`),
  create: (form) => api.post('/faculty', form),
  update: (id, form) => api.patch(`/faculty/${id}`, form),
};

export default facultyApi;
