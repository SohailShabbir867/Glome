export const shouldRefresh = (status, retried, isAuthRoute, authorization) =>
  status === 401 && !retried && !isAuthRoute && Boolean(authorization);

export const isRejectedSession = (error) => error?.response?.status === 401;

export const shouldRetryQuery = (failureCount, error) =>
  error?.response?.status !== 429 && failureCount < 1;
