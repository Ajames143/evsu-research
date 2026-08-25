import api from './axios';

export const progressApi = {
  list: (params) => api.get('/progress', { params }),
  add: (form) => api.post('/progress', form),
};

export default progressApi;
