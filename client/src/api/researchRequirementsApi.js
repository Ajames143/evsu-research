import api from './axios';

export const researchRequirementsApi = {
  list: () => api.get('/research-requirements'),
  upsertAll: (requirements) => api.put('/research-requirements', { requirements }),
  complianceDashboard: (params) => api.get('/research-requirements/compliance', { params }),
  complianceForMe: (params) => api.get('/research-requirements/compliance/me', { params }),
  exemptions: (params) => api.get('/research-requirements/exemptions', { params }),
  createExemption: (body) => api.post('/research-requirements/exemptions', body),
  revokeExemption: (id) => api.patch(`/research-requirements/exemptions/${id}/revoke`),
  quotaForMe: (params) => api.get('/research-requirements/quota/me', { params }),
};

export default researchRequirementsApi;
