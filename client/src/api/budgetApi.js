import api from './axios';

export const budgetApi = {
  lines: (params) => api.get('/budget/lines', { params }),
  createLine: (form) => api.post('/budget/lines', form),
  updateLine: (id, form) => api.patch(`/budget/lines/${id}`, form),
  removeLine: (id) => api.delete(`/budget/lines/${id}`),

  expenditures: (params) => api.get('/budget/expenditures', { params }),
  createExpenditure: (form) => api.post('/budget/expenditures', form),
  decideExpenditure: (id, decision) => api.patch(`/budget/expenditures/${id}/approve`, { decision }),
  removeExpenditure: (id) => api.delete(`/budget/expenditures/${id}`),

  summary: (proposalId) => api.get('/budget/summary', { params: { proposal_id: proposalId } }),

  // analytics / exportBlob take the same filter params as lines() and expenditures().
  analytics: (params) => api.get('/budget/analytics', { params }),
  filterOptions: () => api.get('/budget/filter-options'),
  exportBlob: (params) => api.get('/budget/export', { params, responseType: 'blob' }),
};

export default budgetApi;
