import axios from 'axios';

// One configured axios instance for the whole app.
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  withCredentials: true, // sends the httpOnly refresh-token cookie
  timeout: 20000,
});

// The Redux store imports this file, so the store is attached after creation
// (importing it here would be a circular import).
let getToken = () => null;
let onToken = () => {};
let onSessionLost = () => {};

export const attachAuth = ({ read, write, lost }) => {
  getToken = read;
  onToken = write;
  onSessionLost = lost;
};

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// When the access token expires, ask for a new one once, then retry the failed request.
// Several requests failing at the same time share one refresh call.
let refreshing = null;

export const refreshSession = () => {
  refreshing ||= axios
    .post(`${api.defaults.baseURL}/auth/refresh`, null, { withCredentials: true })
    .then((res) => {
      const { accessToken, user } = res.data.data;
      onToken(accessToken, user);
      return accessToken;
    })
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
};

const AUTH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh', '/auth/forgot-password', '/auth/reset-password'];

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const isAuthCall = AUTH_PATHS.some((p) => original?.url?.includes(p));

    if (status === 401 && original && !original._retried && !isAuthCall && getToken()) {
      original._retried = true;
      try {
        const token = await refreshSession();
        original.headers.Authorization = `Bearer ${token}`;
        return api(original);
      } catch {
        onSessionLost();
      }
    }
    return Promise.reject(error);
  },
);

/** A readable message for toasts and forms. */
export const getErrorMessage = (error) =>
  error?.response?.data?.message ||
  (error?.code === 'ECONNABORTED' ? 'The server took too long to answer. Try again' : null) ||
  (error?.message === 'Network Error' ? 'Cannot reach the server. Check your connection' : null) ||
  error?.message ||
  'Something went wrong';

/** Field errors from the server as { field: 'message' }. */
export const getFieldErrors = (error) => {
  const raw = error?.response?.data?.errors;
  if (!raw) return {};
  return Object.fromEntries(
    Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v[0] : String(v)]),
  );
};

// Every API response is { success, message, data, meta }. These return just what the screens need.
export const get = (url, params) => api.get(url, { params }).then((r) => r.data);
export const post = (url, body) => api.post(url, body).then((r) => r.data);
export const put = (url, body) => api.put(url, body).then((r) => r.data);
export const patch = (url, body) => api.patch(url, body).then((r) => r.data);
export const del = (url) => api.delete(url).then((r) => r.data);
