import api from './axios.js';

/**
 * authService
 * All API calls related to authentication and the current user session.
 */
const authService = {
  /** Log in with email + password */
  login: (credentials) => api.post('/auth/login', credentials),

  /** Log out and invalidate the current session */
  logout: () => api.post('/auth/logout'),

  /** Get the currently authenticated user profile */
  me: () => api.get('/auth/me'),

  /** Request a password-reset email */
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }),

  /** Submit a new password using the reset token */
  resetPassword: (token, password) =>
    api.post('/auth/reset-password', { token, password }),
};

export default authService;
