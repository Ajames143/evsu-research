import api from './axios';

/**
 * Faculty research clearance (server/migrations/076_faculty_clearance.sql).
 * Periods and the roster are RMEO/admin; `forMe` is any faculty member's own.
 */
export const clearanceApi = {
  periods: () => api.get('/clearance/periods'),
  createPeriod: (payload) => api.post('/clearance/periods', payload),
  updatePeriod: (id, payload) => api.patch(`/clearance/periods/${id}`, payload),
  roster: (id, params) => api.get(`/clearance/periods/${id}/roster`, { params }),
  run: (id) => api.post(`/clearance/periods/${id}/run`),
  override: (id, facultyId, payload) =>
    api.put(`/clearance/periods/${id}/faculty/${facultyId}/override`, payload),
  forMe: (params) => api.get('/clearance/me', { params }),
};

export default clearanceApi;
