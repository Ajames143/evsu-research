import api from './axios';

export const outcomesApi = {
  indicators: (params) => api.get('/outcomes/indicators', { params }),
  createIndicator: (form) => api.post('/outcomes/indicators', form),
  updateIndicator: (id, form) => api.patch(`/outcomes/indicators/${id}`, form),
  removeIndicator: (id) => api.delete(`/outcomes/indicators/${id}`),
  addReading: (id, form) => api.post(`/outcomes/indicators/${id}/readings`, form),

  milestones: (params) => api.get('/outcomes/milestones', { params }),
  createMilestone: (form) => api.post('/outcomes/milestones', form),
  updateMilestone: (id, form) => api.patch(`/outcomes/milestones/${id}`, form),
  removeMilestone: (id) => api.delete(`/outcomes/milestones/${id}`),
};

export default outcomesApi;
