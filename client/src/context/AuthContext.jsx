import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as api from '../services/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  // Customer and Admin sessions are completely separate and never overwrite each other.
  const [user, setUser] = useState(() => api.readSession('customer'));
  const [adminUser, setAdminUser] = useState(() => api.readSession('admin'));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [errorCode, setErrorCode] = useState('');

  useEffect(() => {
    const onExpired = (event) => {
      const scope = event?.detail?.scope;
      if (scope === 'admin') setAdminUser(null);
      else if (scope === 'customer') setUser(null);
    };
    window.addEventListener('sb:session-expired', onExpired);
    return () => window.removeEventListener('sb:session-expired', onExpired);
  }, []);

  const login = useCallback(async (credentials) => {
    setLoading(true);
    setError('');
    setErrorCode('');
    try {
      const session = await api.login(credentials);
      setUser(session);
      return session;
    } catch (err) {
      setError(err.message);
      setErrorCode(err.code || '');
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const register = useCallback(async (payload) => {
    setLoading(true);
    setError('');
    setErrorCode('');
    try {
      const result = await api.register(payload);
      // Pending signups get no session token and must not be signed in.
      if (result?.pendingApproval) return result;
      setUser(result);
      return result;
    } catch (err) {
      setError(err.message);
      setErrorCode(err.code || '');
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const adminLogin = useCallback(async (credentials) => {
    setLoading(true);
    setError('');
    setErrorCode('');
    try {
      const session = await api.adminLogin(credentials);
      setAdminUser(session);
      return session;
    } catch (err) {
      setError(err.message);
      setErrorCode(err.code || '');
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const adminRegister = useCallback(async (payload) => {
    setLoading(true);
    setError('');
    setErrorCode('');
    try {
      // Pending admin requests do not return a session; do not set a user.
      return await api.adminRegister(payload);
    } catch (err) {
      setError(err.message);
      setErrorCode(err.code || '');
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    api.clearSession('customer');
  }, []);

  const adminLogout = useCallback(() => {
    setAdminUser(null);
    api.clearSession('admin');
  }, []);

  const clearError = useCallback(() => {
    setError('');
    setErrorCode('');
  }, []);

  const value = useMemo(
    () => ({
      user,
      adminUser,
      loading,
      error,
      errorCode,
      isAuthenticated: Boolean(user),
      isCustomer: Boolean(user),
      isAdmin:
        adminUser?.role === 'admin' &&
        adminUser?.approvalStatus !== 'pending' &&
        adminUser?.approvalStatus !== 'denied',
      login,
      register,
      adminLogin,
      adminRegister,
      logout,
      adminLogout,
      clearError,
    }),
    [user, adminUser, loading, error, errorCode, login, register, adminLogin, adminRegister, logout, adminLogout, clearError],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside AuthProvider');
  return context;
}
