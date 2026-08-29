import api from './axios';

export const formOptionsApi = {
  /** @param {'proposal'|'complete_paper'} formType which submission form's catalogue to fetch */
  list: (formType = 'proposal', includeInactive = false) => {
    const params = new URLSearchParams({ form_type: formType });
    if (includeInactive) params.set('all', '1');
    return api.get(`/form-options?${params.toString()}`);
  },
  create: (payload) => api.post('/form-options', payload),
  update: (id, payload) => api.put(`/form-options/${id}`, payload),
  reactivate: (id) => api.put(`/form-options/${id}`, { is_active: 1 }),
  /** Deactivate — reversible, keeps the row for whatever already selected it. */
  remove: (id) => api.delete(`/form-options/${id}`),
  /** Permanent delete — refused server-side if anything has selected it. */
  hardDelete: (id) => api.delete(`/form-options/${id}/permanent`),
};

export default formOptionsApi;
