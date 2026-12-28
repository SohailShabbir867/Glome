import axios from 'axios';
import { store } from '@/app/store';
import { isRejectedSession, shouldRefresh } from './requestPolicy';

// One configured axios instance for the whole app.
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  withCredentials: true, // sends the refresh-token cookie
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = store.getState()?.auth?.accessToken;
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
        // Restore the cart owner before React can observe authenticated credentials.
        store.dispatch({ type: 'cart/setCartUser', payload: user._id || user.id });
        store.dispatch({ type: 'auth/setCredentials', payload: { accessToken, user } });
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
      // A failed logout must not trigger another refresh and logout loop.
      originalRequest.url?.includes('/auth/logout') ||
      originalRequest.url?.includes('/auth/login') ||
      originalRequest.url?.endsWith('/auth/firebase') ||
      originalRequest.url?.includes('/auth/register') ||
      originalRequest.url?.includes('/auth/refresh') ||
      originalRequest.url?.includes('/auth/forgot-password') ||
      originalRequest.url?.includes('/auth/reset-password');

    if (shouldRefresh(error.response?.status, originalRequest._retry, isAuthRoute, originalRequest.headers?.Authorization)) {
      originalRequest._retry = true;
      try {
        const { accessToken } = await requestRefresh();
        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        return api(originalRequest);
      } catch (refreshError) {
        if (!isRejectedSession(refreshError)) return Promise.reject(refreshError);
        try {
          await api.post('/auth/logout');
        } catch {
          // ignore
        }
        store.dispatch({ type: 'cart/setCartUser', payload: 'guest' });
        store.dispatch({ type: 'auth/clearCredentials' });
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
