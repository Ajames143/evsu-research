import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi } from '../api/authApi';
import { useInactivityTimeout } from '../hooks/useInactivityTimeout';
import { sessionExpiredBus } from '../api/sessionExpiredBus';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user,    setUser]    = useState(null);
  const [loading, setLoading] = useState(true);

  // Automatically signs out and prompts session expiry modal if inactive for 30 minutes
  useInactivityTimeout(user, setUser);

  // Verify session on mount
  useEffect(() => {
    authApi.me()
      .then(res => setUser(res.data.user))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  // A 401 from any protected request invalidates the in-memory session too;
  // otherwise the app can continue rendering privileged pages after the API
  // has rejected the cookie.
  useEffect(() => sessionExpiredBus.subscribe(() => setUser(null)), []);

  const login = useCallback(async (email, password, captchaToken) => {
    const res = await authApi.login(email, password, captchaToken);
    setUser(res.data.user);
    try {
      localStorage.setItem('rmeims_last_active', String(Date.now()));
    } catch {
      // Ignore storage errors
    }
    return res.data;
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // Ignore network / expired session errors on logout
    } finally {
      setUser(null);
      try {
        localStorage.removeItem('rmeims_last_active');
      } catch {
        // Ignore storage errors
      }
    }
  }, []);

  // Re-pulls /auth/me so changes made elsewhere (e.g. Settings' photo/profile
  // updates) are reflected in the Topbar/Sidebar, which read from this context
  // rather than Settings' own /settings fetch.
  const refreshUser = useCallback(async () => {
    const res = await authApi.me();
    setUser(res.data.user);
    return res.data.user;
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};
