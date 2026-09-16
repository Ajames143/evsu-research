import api from './axios';

export const dashboardApi = {
  stats: (params) => api.get('/dashboard/stats', { params }),
  analytics: (params) => api.get('/dashboard/analytics', { params }),
  exportBlob: () => api.get('/dashboard/export', { responseType: 'blob' }),
};

export default dashboardApi;
