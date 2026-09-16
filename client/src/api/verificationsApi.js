import api from './axios';

export const verificationsApi = {
  list: (params) => api.get('/verifications', { params }),
  counts: () => api.get('/verifications/counts'),
  decide: (type, id, payload) => api.patch(`/verifications/${type}/${id}`, payload),
};

export default verificationsApi;
