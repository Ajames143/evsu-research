import api from './axios';

export const siteSettingsApi = {
  /** Fetch the public-facing site settings (form instructions, etc.) */
  get: () => api.get('/site-settings'),

  /** Admin-only: update one or both instruction lists.
   * @param {{ form_instructions_proposal?: string[], form_instructions_complete_paper?: string[] }} body
   */
  update: (body) => api.put('/site-settings', body),
};

export default siteSettingsApi;
