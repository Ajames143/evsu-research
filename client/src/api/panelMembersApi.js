import api from './axios';

/**
 * Panel membership — which reviewers sit for which cluster, on which track
 * (server/migrations/075_review_panel_members.sql). Admin-only.
 */
export const panelMembersApi = {
  roster: () => api.get('/panel-members'),
  replaceForUser: (userId, memberships) => api.put(`/panel-members/${userId}`, { memberships }),
};

export default panelMembersApi;
