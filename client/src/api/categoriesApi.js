import api from './axios';

export const categoriesApi = {
  list: (includeInactive = false) => api.get(includeInactive ? '/categories?all=1' : '/categories'),
  create: (form) => api.post('/categories', form),
  update: (id, form) => api.put(`/categories/${id}`, form),
  toggleActive: (cat) => api.put(`/categories/${cat.id}`, { is_active: cat.is_active ? 0 : 1 }),
  remove: (id) => api.delete(`/categories/${id}`),
  forProposal: (proposalId) => api.get(`/categories/proposal/${proposalId}`),
  setForProposal: (proposalId, categoryIds) => api.put(`/categories/proposal/${proposalId}`, { category_ids: categoryIds }),
};

export default categoriesApi;
