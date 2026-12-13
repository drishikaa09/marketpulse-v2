import axios from 'axios';
import { clearStoredAuth, getStoredToken } from '../utils/authStorage';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

let unauthorizedHandler = null;

export const setUnauthorizedHandler = (handler) => {
  unauthorizedHandler = handler;
};

export const normalizeApiError = (error) => {
  if (!error) {
    return 'An unexpected error occurred.';
  }

  if (error.response) {
    const { status, data } = error.response;
    if (data && typeof data.message === 'string' && data.message.trim()) {
      return data.message.trim();
    }
    if (status === 400) return 'Please check your input and try again.';
    if (status === 401) return 'Authentication required. Please sign in again.';
    if (status === 403) return 'You do not have permission to perform this action.';
    if (status === 404) return 'Requested resource was not found.';
    if (status === 409) return 'A conflicting record already exists.';
    if (status >= 500) return 'Server error. Please try again shortly.';
    return `Request failed with status ${status}.`;
  }

  if (error.request) {
    return 'Unable to reach the server. Please check your connection.';
  }

  return error.message || 'An unexpected error occurred.';
};

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use(
  (config) => {
    const token = getStoredToken();
    if (token) {
      config.headers = config.headers || {};
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const requestUrl = error.config?.url || '';
    const isLoginRequest = requestUrl.endsWith('/auth/login');

    if (status === 401 && !isLoginRequest) {
      clearStoredAuth();
      if (typeof unauthorizedHandler === 'function') {
        unauthorizedHandler();
      }
      if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
        window.location.assign('/login');
      }
    }

    const normalizedError = new Error(normalizeApiError(error));
    normalizedError.status = status;
    return Promise.reject(normalizedError);
  }
);

export default apiClient;
