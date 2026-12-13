import api from './axios';

export const reportsApi = {
  stats: (params, signal) => api.get('/reports/stats', { params, signal }),
  byDepartment: (params, signal) => api.get('/reports/by-department', { params, signal }),
  byStage: () => api.get('/reports/by-stage'),
  monthlyTrend: (params, signal) => api.get('/reports/monthly-trend', { params, signal }),
  budgetDistribution: (params, signal) => api.get('/reports/budget-distribution', { params, signal }),
  byYear: () => api.get('/reports/by-year'),
  turnaround: (params, signal) => api.get('/reports/turnaround', { params, signal }),
  exportExcelUrl: (params) => `/api/reports/export-excel${params ? `?${new URLSearchParams(params)}` : ''}`,
  exportExcelBlob: (params) => api.get('/reports/export-excel', { params, responseType: 'blob' }),
  reviewerLoad: () => api.get('/reports/reviewer-load'),
  byCampus: (params, signal) => api.get('/reports/by-campus', { params, signal }),
  byRank: (params, signal) => api.get('/reports/by-rank', { params, signal }),
  byCollege: (params, signal) => api.get('/reports/by-college', { params, signal }),
  publicationStats: (params, signal) => api.get('/reports/publication-stats', { params, signal }),
  byFundingSource: (params, signal) => api.get('/reports/by-funding-source', { params, signal }),
  outcomesMonitoring: (signal) => api.get('/reports/outcomes-monitoring', { signal }),
};

export default reportsApi;
