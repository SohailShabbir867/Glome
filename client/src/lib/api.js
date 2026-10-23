import axios from 'axios';
import { store } from '@/app/store';
import { selectAccessToken, setCredentials, clearCredentials } from '@/features/auth/authSlice';

// One configured axios instance for the whole app.
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  withCredentials: true, // sends the refresh-token cookie
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = selectAccessToken(store.getState());
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (!originalRequest) return Promise.reject(error);

    const isAuthRoute =
      originalRequest.url?.includes('/auth/login') ||
      originalRequest.url?.includes('/auth/register') ||
      originalRequest.url?.includes('/auth/refresh') ||
      originalRequest.url?.includes('/auth/forgot-password') ||
      originalRequest.url?.includes('/auth/reset-password');

    if (error.response?.status === 401 && !originalRequest._retry && !isAuthRoute) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        })
          .then((token) => {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest);
          })
          .catch((err) => Promise.reject(err));
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const { data: res } = await api.post('/auth/refresh');
        const newAccessToken = res?.data?.accessToken;
        const user = res?.data?.user;

        if (newAccessToken && user) {
          store.dispatch(setCredentials({ accessToken: newAccessToken, user }));
          processQueue(null, newAccessToken);
          originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
          return api(originalRequest);
        }
        throw new Error('Refresh response missing token or user');
      } catch (refreshError) {
        processQueue(refreshError, null);
        store.dispatch(clearCredentials());
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  },
);

// Convenience wrappers so callers can write `await get('/products')`
export const get = (url, config) => api.get(url, config).then((res) => res.data);
export const post = (url, data, config) => api.post(url, data, config).then((res) => res.data);
export const put = (url, data, config) => api.put(url, data, config).then((res) => res.data);
export const patch = (url, data, config) => api.patch(url, data, config).then((res) => res.data);
export const del = (url, config) => api.delete(url, config).then((res) => res.data);

// Form error handler for validation responses
export const getFieldErrors = (error) => {
  const errors = error?.response?.data?.errors;
  if (!errors) return {};
  if (Array.isArray(errors)) {
    return Object.fromEntries(errors.map((e) => [e.path || e.field, e.message]));
  }
  return errors;
};

// Turns any axios error into a readable message for toasts/forms.
export const getErrorMessage = (error) =>
  error?.response?.data?.message || error?.message || 'Something went wrong';
