import api from './axios';

export const dashboardApi = {
  stats: (params) => api.get('/dashboard/stats', { params }),
  analytics: (params) => api.get('/dashboard/analytics', { params }),
};

export default dashboardApi;
