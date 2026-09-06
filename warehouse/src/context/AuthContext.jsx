import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../api/client.js';

const TOKEN_KEY = 'pharma_warehouse_token';
const USER_KEY = 'pharma_warehouse_user';
const ALLOWED_ROLES = ['warehouse', 'admin'];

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
        requiredRole: 'warehouse'
      });
      if (res.data.success) {
        const userData = res.data.data;
        if (!ALLOWED_ROLES.includes(userData.role)) {
          return {
            success: false,
            message: 'Access Denied: You must be Warehouse staff or Admin to access Warehouse Hub.'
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

  const register = async (formData) => {
    try {
      const payload = {
        ...formData,
        role: 'warehouse'
      };
      const res = await api.post('/auth/register', payload);
      if (res.data.success) {
        const userData = res.data.data;
        setUser(userData.user);
        localStorage.setItem(TOKEN_KEY, userData.token);
        localStorage.setItem(USER_KEY, JSON.stringify(userData.user));
        return { success: true };
      }
      return { success: false, message: res.data.error || res.data.message || 'Registration failed' };
    } catch (err) {
      return {
        success: false,
        message: err.response?.data?.error || err.response?.data?.message || err.message || 'Registration failed'
      };
    }
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  };

  return (
    <AuthContext.Provider value={{ user, login, register, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
