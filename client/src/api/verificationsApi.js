import api from './axios';

export const verificationsApi = {
  list: (params) => api.get('/verifications', { params }),
  counts: () => api.get('/verifications/counts'),
  exportAccomplishments: (params) => api.get('/verifications/export', { params, responseType: 'blob' }),
  importAccomplishments: (file) => {
    const form = new FormData();
    form.append('workbook', file);
    return api.post('/verifications/import', form, { headers: { 'Content-Type': 'multipart/form-data' } });
  },
  decide: (type, id, payload) => api.patch(`/verifications/${type}/${id}`, payload),
  /** Admin only: send a verified record back to the waiting queue. */
  unverify: (type, id) => api.post(`/verifications/${type}/${id}/unverify`),
  /** Verify every waiting record matching { type, search }; returns { verified, skipped, remaining }. */
  verifyAll: (filters) => api.post('/verifications/verify-all', filters),
};

export default verificationsApi;
