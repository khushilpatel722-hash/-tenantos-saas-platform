/**
 * context/AuthContext.jsx
 * -------------------------------------------------------------
 * Holds the logged-in user for the CURRENT tenant.
 * Week 3: also holds the user's PERMISSIONS and the tenant's FEATURE FLAGS (sent by the API),
 * so the UI can show or hide pages and buttons: can('projects:create'), features.projects.
 * (Hiding is only a convenience: the API enforces every permission again.)
 *
 * status: 'loading' | 'authenticated' | 'anonymous'
 *
 * - On start: if a token is stored for this tenant -> GET /api/auth/me
 * - login()   -> POST /api/auth/login, store token for this tenant only
 * - logout()  -> POST /api/auth/logout (server revokes the token), clear storage
 * - Listens for API auth problems (expired / revoked / tenant mismatch)
 *   and logs the user out automatically.
 * - Schedules an automatic logout when the access token expires.
 */
import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { authService } from '../services/authService';
import { AUTH_EVENT } from '../services/api';
import { clearSession, getSession, saveSession } from '../utils/storage';
import { useTenant } from '../hooks/useTenant';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const { slug, status: tenantStatus } = useTenant();
  const navigate = useNavigate();
  const [state, setState] = useState({ user: null, status: 'loading', permissions: [], features: {} });
  const expiryTimer = useRef(null);

  // navigate() changes identity on every route change; keep it in a ref so the
  // session is NOT re-checked each time the user moves between pages.
  const navigateRef = useRef(navigate);
  useEffect(() => {
    navigateRef.current = navigate;
  }, [navigate]);

  const endSession = useCallback(
    (reason, target = '/login') => {
      clearSession(slug);
      setState({ user: null, status: 'anonymous', permissions: [], features: {} });
      if (reason) navigateRef.current(target, { replace: true, state: { reason } });
    },
    [slug]
  );

  const scheduleExpiry = useCallback(
    (expiresAt) => {
      clearTimeout(expiryTimer.current);
      if (!expiresAt) return;
      const ms = new Date(expiresAt).getTime() - Date.now();
      // setTimeout supports max ~24.8 days
      if (ms > 0 && ms < 2 ** 31 - 1) {
        expiryTimer.current = setTimeout(() => endSession('expired'), ms);
      }
    },
    [endSession]
  );

  // Restore the session when the app loads (or the tenant changes).
  useEffect(() => {
    let active = true;
    if (!slug || tenantStatus === 'none' || tenantStatus === 'error') {
      setState({ user: null, status: 'anonymous', permissions: [], features: {} });
      return undefined;
    }
    if (tenantStatus === 'loading') {
      setState((s) => ({ ...s, status: 'loading' }));
      return undefined;
    }

    const session = getSession(slug);
    if (!session) {
      setState({ user: null, status: 'anonymous', permissions: [], features: {} });
      return undefined;
    }

    setState((s) => ({ ...s, status: 'loading' }));
    authService
      .me()
      .then(({ user, permissions, features }) => {
        if (!active) return;
        setState({ user, status: 'authenticated', permissions: permissions || [], features: features || {} });
        scheduleExpiry(session.expiresAt);
      })
      .catch((err) => {
        if (!active) return;
        if (err.status === 401 || err.status === 403) clearSession(slug);
        setState({ user: null, status: 'anonymous', permissions: [], features: {} });
      });

    return () => {
      active = false;
    };
  }, [slug, tenantStatus, scheduleExpiry]);

  // React to auth problems reported by the API layer.
  useEffect(() => {
    const onAuthProblem = (event) => {
      const { code } = event.detail || {};
      if (code === 'TENANT_MISMATCH') endSession('tenant-mismatch', '/unauthorized');
      else endSession(code === 'TOKEN_EXPIRED' ? 'expired' : 'session-ended');
    };
    window.addEventListener(AUTH_EVENT, onAuthProblem);
    return () => window.removeEventListener(AUTH_EVENT, onAuthProblem);
  }, [endSession]);

  useEffect(() => () => clearTimeout(expiryTimer.current), []);

  // Used by login and by "accept invitation" (both return token + user + permissions + features).
  const startSession = useCallback(
    (data) => {
      saveSession(slug, { token: data.token, expiresAt: data.expiresAt });
      setState({ user: data.user, status: 'authenticated', permissions: data.permissions || [], features: data.features || {} });
      scheduleExpiry(data.expiresAt);
      return data;
    },
    [slug, scheduleExpiry]
  );

  const login = useCallback(async (email, password) => startSession(await authService.login(email, password)), [startSession]);

  /** Re-read permissions and feature flags (after an admin changed a role or a flag). */
  const refreshAccess = useCallback(async () => {
    const { user, permissions, features } = await authService.me();
    setState((s) => ({ ...s, user, permissions: permissions || [], features: features || {} }));
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } catch {
      /* even if the API call fails, forget the token locally */
    }
    clearTimeout(expiryTimer.current);
    endSession('logged-out');
  }, [endSession]);

  const updateUser = useCallback((user) => setState((s) => ({ ...s, user })), []);

  const replaceToken = useCallback(
    ({ token, expiresAt }) => {
      saveSession(slug, { token, expiresAt });
      scheduleExpiry(expiresAt);
    },
    [slug, scheduleExpiry]
  );

  const value = useMemo(
    () => ({
      user: state.user,
      status: state.status,
      permissions: state.permissions,
      features: state.features,
      can: (permission) => state.permissions.includes(permission),
      canAny: (...list) => list.some((p) => state.permissions.includes(p)),
      isAuthenticated: state.status === 'authenticated',
      startSession,
      refreshAccess,
      login,
      logout,
      updateUser,
      replaceToken,
    }),
    [state, startSession, refreshAccess, login, logout, updateUser, replaceToken]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
