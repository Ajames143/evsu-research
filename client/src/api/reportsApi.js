import api from './axios';

export const reportsApi = {
  stats: (params) => api.get('/reports/stats', { params }),
  byDepartment: (params) => api.get('/reports/by-department', { params }),
  byStage: () => api.get('/reports/by-stage'),
  monthlyTrend: (params) => api.get('/reports/monthly-trend', { params }),
  budgetDistribution: () => api.get('/reports/budget-distribution'),
  byYear: () => api.get('/reports/by-year'),
  turnaround: (params) => api.get('/reports/turnaround', { params }),
  exportExcelUrl: (params) => `/api/reports/export-excel${params ? `?${new URLSearchParams(params)}` : ''}`,
  reviewerLoad: () => api.get('/reports/reviewer-load'),
};

export default reportsApi;
