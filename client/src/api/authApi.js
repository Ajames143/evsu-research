import api from './axios';

export const authApi = {
  captchaConfig: () => api.get('/auth/captcha-config'),
  departments: () => api.get('/auth/departments'),
  login: (email, password, captchaToken) => api.post('/auth/login', { email, password, captchaToken }),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
  register: (form) => api.post('/auth/register', form),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),
  resetPassword: (token, password) => api.post('/auth/reset-password', { token, password }),
  verifyEmail: (token) => api.get('/auth/verify-email', { params: { token } }),
};

export default authApi;
