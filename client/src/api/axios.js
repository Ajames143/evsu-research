import axios from 'axios';
import { sessionExpiredBus } from './sessionExpiredBus';

const api = axios.create({
  baseURL: '/api',
  withCredentials: true,          // sends httpOnly cookie on every request
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  if (!['get', 'head', 'options'].includes(config.method)) {
    config.headers.set('X-CSRF-Protection', '1');
  }
  return config;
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
const PUBLIC_ROUTES = ['/login', '/register', '/forgot-password', '/reset-password', '/verify-email', '/landing', '/terms', '/privacy'];

const onPublicRoute = () =>
  window.location.pathname === '/' ||
  PUBLIC_ROUTES.some((route) => window.location.pathname.startsWith(route));

// Response interceptor — announce a 401 on the bus so SessionExpiredWatcher can
// raise a toast without destroying the page (and its form state).
// Hard-navigating to /login is intentionally avoided here: a full page reload
// wipes all React state, including anything the user was typing in a form.
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && !onPublicRoute()) {
      sessionExpiredBus.emit();
    }
    return Promise.reject(err);
  }
);

export default api;
