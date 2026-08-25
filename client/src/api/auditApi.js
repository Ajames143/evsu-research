import api from './axios';

export const auditApi = {
  list: (params) => api.get('/audit', { params }),
};

export default auditApi;
