import api from './axios.js';

/**
 * proposalService
 * All API calls related to research proposals.
 */
const proposalService = {
  /** Get paginated + filtered proposal list */
  getAll: (params = {}) => api.get('/proposals', { params }),

  /** Get a single proposal with documents, progress, and reviews */
  getById: (id) => api.get(`/proposals/${id}`),

  /** Create a new proposal. Pass FormData for file uploads. */
  create: (data) => {
    const isFormData = data instanceof FormData;
    return api.post('/proposals', data, {
      headers: isFormData ? { 'Content-Type': 'multipart/form-data' } : {},
    });
  },

  /** Update an existing proposal */
  update: (id, data) => api.put(`/proposals/${id}`, data),

  /** Change proposal status (admin/coordinator only) */
  updateStatus: (id, action, comments = '') =>
    api.patch(`/proposals/${id}/status`, { action, comments }),

  /** Soft-delete a proposal (admin/coordinator only) */
  remove: (id) => api.delete(`/proposals/${id}`),
};

export default proposalService;
