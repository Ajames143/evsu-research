import api from './axios';

export const proposalsApi = {
  list: (params) => api.get('/proposals', { params }),
  // analytics / filterOptions / export take the same filter params as list().
  analytics: (params) => api.get('/proposals/analytics', { params }),
  filterOptions: () => api.get('/proposals/filter-options'),
  exportBlob: (params) => api.get('/proposals/export', { params, responseType: 'blob' }),
  presenters: () => api.get('/proposals/meta/presenters'),
  documents: (params) => api.get('/proposals/documents', { params }),
  outputRecords: (params) => api.get('/proposals/output-records', { params }),
  /** Check for existing proposals with similar titles. */
  checkSimilar: (title, excludeId) => api.get('/proposals/check-similar', {
    params: { title, ...(excludeId ? { exclude_id: excludeId } : {}) },
  }),
  find: (id) => api.get(`/proposals/${id}`),
  /** Quick submit — no open Call for Proposal required. Accepts FormData. */
  quickCreate: (formData) => api.post('/proposals/quick', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  updateDraftForm: (id, formData) => api.put(`/proposals/${id}/draft-form`, formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  create: (formData) => api.post('/proposals', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  update: (id, body) => api.put(`/proposals/${id}`, body),
  submit: (id) => api.patch(`/proposals/${id}/submit`),
  updateFlags: (id, body) => api.patch(`/proposals/${id}/flags`, body),
  startPaper: (id) => api.post(`/proposals/${id}/start-paper`),
  changeStatus: (id, action, comments) => api.patch(`/proposals/${id}/status`, { action, comments }),
  requestUpdate: (id, body) => api.post(`/proposals/${id}/request-update`, body),
  remove: (id) => api.delete(`/proposals/${id}`),
  // Linked research (migration 081)
  links: (id) => api.get(`/proposals/${id}/links`),
  setLinkParent: (id, parentId) => api.put(`/proposals/${id}/links/parent`, { parent_proposal_id: parentId }),
  linkPublication: (id, pubId) => api.put(`/proposals/${id}/links/publications/${pubId}`),
  unlinkPublication: (id, pubId) => api.delete(`/proposals/${id}/links/publications/${pubId}`),
  // Opportunity ratings (migration 083)
  policyUtilizations: (id) => api.get(`/proposals/${id}/policy-utilizations`),
  createPolicyUtilization: (id, body) => api.post(`/proposals/${id}/policy-utilizations`, body),
  updatePolicyUtilization: (recordId, body) => api.patch(`/policy-utilizations/${recordId}`, body),
  removePolicyUtilization: (recordId) => api.delete(`/policy-utilizations/${recordId}`),
  opportunities: (id) => api.get(`/proposals/${id}/opportunities`),
  rateOpportunity: (id, dimension, body) => api.put(`/proposals/${id}/opportunities/${dimension}`, body),
  suggestOpportunity: (id, dimension, body) => api.put(`/proposals/${id}/opportunities/${dimension}/suggestion`, body),
};

export default proposalsApi;
