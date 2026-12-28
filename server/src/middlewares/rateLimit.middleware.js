import rateLimit from 'express-rate-limit';
import { REFRESH_COOKIE } from '../services/token.service.js';

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;

export const RATE_LIMIT_DEFAULTS = Object.freeze({
  API_READ_WINDOW_MS: FIFTEEN_MINUTES_MS,
  API_READ_LIMIT: 1500,
  API_WRITE_WINDOW_MS: FIFTEEN_MINUTES_MS,
  API_WRITE_LIMIT: 300,
  AUTH_WINDOW_MS: FIFTEEN_MINUTES_MS,
  AUTH_LIMIT: 20,
  REFRESH_WINDOW_MS: FIFTEEN_MINUTES_MS,
  REFRESH_COOKIE_LIMIT: 120,
  REFRESH_ANON_LIMIT: 180,
  TEST_GLOBAL_LIMIT: 10000,
  TEST_AUTH_LIMIT: 1000,
});

const READ_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const stripQuery = (url = '') => url.split('?')[0];

export const isReadMethod = (req) => READ_METHODS.has(req.method);

export const isHealthPath = (req) => {
  const path = stripQuery(req.originalUrl || req.url || req.path || '');
  return /^\/(?:(?:api\/)?v1\/)?health\/?$/.test(path);
};

// Endpoints that enforce their own dedicated auth/refresh rate limiters so they are not double-counted
// against the shared mutation budget or allowed to starve storefront reads.
export const isDedicatedAuthPath = (req) => {
  const path = stripQuery(req.originalUrl || req.url || req.path || '');
  return /^\/(?:(?:api\/)?v1\/)?auth\/(?:login|register|firebase(?:\/link)?|refresh|forgot-password|reset-password)\/?$/.test(
    path,
  );
};

export const hasRefreshCookie = (req) => Boolean(req.cookies?.[REFRESH_COOKIE]);

const isTestEnv = () => process.env.NODE_ENV === 'test';

export const createApiReadLimiter = ({
  windowMs = RATE_LIMIT_DEFAULTS.API_READ_WINDOW_MS,
  limit = isTestEnv() ? RATE_LIMIT_DEFAULTS.TEST_GLOBAL_LIMIT : RATE_LIMIT_DEFAULTS.API_READ_LIMIT,
} = {}) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => !isReadMethod(req) || isHealthPath(req),
    message: { success: false, message: 'Too many requests, please try again later' },
  });

export const createApiWriteLimiter = ({
  windowMs = RATE_LIMIT_DEFAULTS.API_WRITE_WINDOW_MS,
  limit = isTestEnv() ? RATE_LIMIT_DEFAULTS.TEST_GLOBAL_LIMIT : RATE_LIMIT_DEFAULTS.API_WRITE_LIMIT,
} = {}) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => isReadMethod(req) || isHealthPath(req) || isDedicatedAuthPath(req),
    message: { success: false, message: 'Too many requests, please try again later' },
  });

// Strict brute-force protection for credentialed auth endpoints (login, register, reset, firebase).
export const createAuthLimiter = ({
  windowMs = RATE_LIMIT_DEFAULTS.AUTH_WINDOW_MS,
  limit = isTestEnv() ? RATE_LIMIT_DEFAULTS.TEST_AUTH_LIMIT : RATE_LIMIT_DEFAULTS.AUTH_LIMIT,
} = {}) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, message: 'Too many attempts, please try again in a few minutes' },
  });

// Isolate cookie-bearing session refreshes from anonymous cookie-less refresh probes so guest boot
// probes on a shared NAT IP cannot exhaust authenticated users' token refresh allowance.
export const createRefreshLimiter = ({
  windowMs = RATE_LIMIT_DEFAULTS.REFRESH_WINDOW_MS,
  cookieLimit = isTestEnv() ? RATE_LIMIT_DEFAULTS.TEST_AUTH_LIMIT : RATE_LIMIT_DEFAULTS.REFRESH_COOKIE_LIMIT,
  anonLimit = isTestEnv() ? RATE_LIMIT_DEFAULTS.TEST_AUTH_LIMIT : RATE_LIMIT_DEFAULTS.REFRESH_ANON_LIMIT,
} = {}) => {
  const cookieLimiter = rateLimit({
    windowMs,
    limit: cookieLimit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => !hasRefreshCookie(req),
    message: { success: false, message: 'Too many refresh requests, please try again later' },
  });

  const anonLimiter = rateLimit({
    windowMs,
    limit: anonLimit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => hasRefreshCookie(req),
    message: { success: false, message: 'Too many refresh requests, please try again later' },
  });

  return [cookieLimiter, anonLimiter];
};

export const apiReadLimiter = createApiReadLimiter();
export const apiWriteLimiter = createApiWriteLimiter();
export const authLimiter = createAuthLimiter();
export const refreshLimiter = createRefreshLimiter();
