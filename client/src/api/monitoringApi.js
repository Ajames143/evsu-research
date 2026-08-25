import api from './axios';

export const monitoringApi = {
  list: (params) => api.get('/monitoring', { params }),
  summary: (params) => api.get('/monitoring/summary', { params }),
};

export default monitoringApi;
