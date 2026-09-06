import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/client.js';

const TOKEN_KEY = 'pharma_admin_token';
const USER_KEY = 'pharma_admin_user';
const ALLOWED_ROLES = ['admin'];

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
        if (res.data?.success && ALLOWED_ROLES.includes(res.data.data.role)) {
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
      const res = await api.post('/auth/login', {
        username,
        password,
        requiredRole: 'admin'
      });
      if (res.data.success) {
        const userData = res.data.data;
        if (!ALLOWED_ROLES.includes(userData.role)) {
          return {
            success: false,
            message: 'Access Denied: Only Owner / Super Admin can access this confidential ERP portal.'
          };
        }
        setUser(userData);
        localStorage.setItem(TOKEN_KEY, userData.token);
        localStorage.setItem(USER_KEY, JSON.stringify(userData));
        return { success: true };
      }
      return { success: false, message: res.data.error || res.data.message || 'Login failed' };
    } catch (err) {
      return {
        success: false,
        message: err.response?.data?.error || err.response?.data?.message || err.message || 'Server connection error'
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
