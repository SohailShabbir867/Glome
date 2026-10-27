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

// Single shared refresh promise to prevent refresh races across components/tabs
let sharedRefreshPromise = null;

export const requestRefresh = async () => {
  if (sharedRefreshPromise) return sharedRefreshPromise;

  sharedRefreshPromise = api
    .post('/auth/refresh')
    .then((res) => {
      const data = res?.data?.data || res?.data;
      const accessToken = data?.accessToken;
      const user = data?.user;
      if (accessToken && user) {
        store.dispatch(setCredentials({ accessToken, user }));
        return { accessToken, user };
      }
      throw new Error('Refresh response missing token or user');
    })
    .finally(() => {
      sharedRefreshPromise = null;
    });

  return sharedRefreshPromise;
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
      originalRequest._retry = true;
      try {
        const { accessToken } = await requestRefresh();
        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        try {
          await api.post('/auth/logout');
        } catch {
          // ignore
        }
        store.dispatch(clearCredentials());
        return Promise.reject(refreshError);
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
