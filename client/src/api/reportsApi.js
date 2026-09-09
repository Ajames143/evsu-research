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
  exportExcelBlob: (params) => api.get('/reports/export-excel', { params, responseType: 'blob' }),
  reviewerLoad: () => api.get('/reports/reviewer-load'),
  byCampus: (params) => api.get('/reports/by-campus', { params }),
  byRank: (params) => api.get('/reports/by-rank', { params }),
  byCollege: (params) => api.get('/reports/by-college', { params }),
  publicationStats: (params) => api.get('/reports/publication-stats', { params }),
  byFundingSource: () => api.get('/reports/by-funding-source'),
  outcomesMonitoring: () => api.get('/reports/outcomes-monitoring'),
};

export default reportsApi;
