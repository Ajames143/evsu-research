import api from './axios';

export const settingsApi = {
  profile: () => api.get('/settings'),
  updateProfile: (profile) => api.patch('/settings/profile', profile),
  uploadPhoto: (formData) =>
    api.post('/settings/photo', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  changePassword: (pwForm) => api.patch('/settings/password', pwForm),
  saveNotificationPrefs: (notifPrefs) => api.patch('/settings/notifications', notifPrefs),
};

export default settingsApi;
