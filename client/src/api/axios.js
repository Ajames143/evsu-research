import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,          // sends httpOnly cookie on every request
  headers: { 'Content-Type': 'application/json' },
});

/**
 * Routes a signed-out visitor is entitled to reach.
 *
 * AuthProvider probes /auth/me on mount from every page, so a logged-out
 * visitor gets a 401 no matter where they landed. Redirecting on that 401
 * bounced them off the very pages that exist to be used signed out — sign-up
 * and password reset were unreachable, because the redirect fired before the
 * form could render.
 */
const PUBLIC_ROUTES = ['/login', '/register', '/forgot-password', '/reset-password'];

const onPublicRoute = () =>
  PUBLIC_ROUTES.some((route) => window.location.pathname.startsWith(route));

// Response interceptor — send an expired session back to login, but never
// interrupt someone who is legitimately signed out on a public page.
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && !onPublicRoute()) {
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export default api;
