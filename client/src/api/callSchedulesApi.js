import api from './axios';

export const callSchedulesApi = {
  open: () => api.get('/call-schedules/open'),
  list: (params) => api.get('/call-schedules', { params }),
  save: (body) => api.put('/call-schedules', body),
  remove: (id) => api.delete(`/call-schedules/${id}`),
};

export default callSchedulesApi;
