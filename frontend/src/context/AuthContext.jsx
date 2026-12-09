import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/client.js';

const TOKEN_KEY = 'pharma_admin_token';
const USER_KEY = 'pharma_admin_user';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // Boot: restore session only if the JWT is still valid (server-verified)
  useEffect(() => {
    const verifySession = async () => {
      const token = localStorage.getItem(TOKEN_KEY);
      if (!token) {
        setLoading(false);
        return;
      }
      try {
        const res = await api.get('/auth/me');
        if (res.data?.success) {
          setUser(res.data.data);
          localStorage.setItem(USER_KEY, JSON.stringify(res.data.data));
        } else {
          localStorage.removeItem(TOKEN_KEY);
          localStorage.removeItem(USER_KEY);
        }
      } catch (err) {
        localStorage.removeItem(TOKEN_KEY);
        localStorage.removeItem(USER_KEY);
      } finally {
        setLoading(false);
      }
    };
    verifySession();
  }, []);

  const login = async (username, password) => {
    try {
      const res = await api.post('/auth/login', { username, password });
      if (res.data.success) {
        const userData = res.data.data;
        setUser(userData);
        localStorage.setItem(TOKEN_KEY, userData.token);
        localStorage.setItem(USER_KEY, JSON.stringify(userData));
        return { success: true };
      }
      return { success: false, message: res.data.error || res.data.message || 'Login failed' };
    } catch (err) {
      return {
        success: false,
        message: !err.response || ([502, 504].includes(err.response.status) || (err.response.status >= 500 && !err.response.data?.message))
          ? 'Cannot reach the PharmaDistro server. Check that the backend is running and try again.'
          : err.response.data?.message || err.response.data?.error || 'Sign-in failed. Check the API URL and try again.'
      };
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
