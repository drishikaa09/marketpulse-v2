import { useCallback, useEffect, useMemo, useState } from 'react';
import { getMeRequest, loginRequest } from '../api/authApi';
import { setUnauthorizedHandler } from '../api/client';
import {
  clearStoredAuth,
  getStoredToken,
  getStoredUser,
  setStoredAuth,
  setStoredUser,
} from '../utils/authStorage';
import { AuthContext } from './authContext';

export const AuthProvider = ({ children }) => {
  const [token, setToken] = useState(() => getStoredToken());
  const [user, setUser] = useState(() => (getStoredToken() ? getStoredUser() : null));
  const [initializing, setInitializing] = useState(() => Boolean(getStoredToken()));

  const logout = useCallback(() => {
    clearStoredAuth();
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => {
      setToken(null);
      setUser(null);
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  useEffect(() => {
    let active = true;
    const storedToken = getStoredToken();

    if (!storedToken) {
      return undefined;
    }

    getMeRequest()
      .then((me) => {
        if (!active) return;
        setStoredUser(me);
        setToken(storedToken);
        setUser(me);
      })
      .catch(() => {
        if (!active) return;
        clearStoredAuth();
        setToken(null);
        setUser(null);
      })
      .finally(() => {
        if (active) {
          setInitializing(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async ({ email, password }) => {
    const data = await loginRequest({ email, password });
    setStoredAuth(data.token, data.user);
    setToken(data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const updateUser = useCallback((nextUser) => {
    setStoredUser(nextUser);
    setUser(nextUser);
  }, []);

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticated: Boolean(token && user),
      initializing,
      login,
      logout,
      updateUser,
    }),
    [user, token, initializing, login, logout, updateUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
