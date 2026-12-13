import {shareReads} from './shareReads.js';
import axios from 'axios';

const getBaseUrl = () => {
  const envUrl = import.meta.env.VITE_API_BASE_URL;
  if (envUrl) {
    return envUrl.replace(/\/+$/, '');
  }
  return '/api';
};

const api = axios.create({
  baseURL: getBaseUrl(),
  adapter: shareReads(axios.getAdapter(axios.defaults.adapter),()=>new axios.CanceledError()),
  timeout: 15000
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('pharma_admin_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      localStorage.removeItem('pharma_admin_token');
      localStorage.removeItem('pharma_admin_user');
    }
    return Promise.reject(error);
  }
);

export default api;
