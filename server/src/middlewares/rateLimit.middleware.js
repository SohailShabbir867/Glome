import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { REFRESH_COOKIE, verifyRefreshToken } from '../services/token.service.js';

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

const MAX_REFRESH_TOKEN_LENGTH = 2048;
const verifiedRefreshSubjectCache = new WeakMap();

// Cryptographically verify the refresh cookie against JWT_REFRESH_SECRET and cache per request so
// forged, expired, malformed, or wrong-secret cookies can never enter authenticated refresh buckets.
export const getVerifiedRefreshSubject = (req) => {
  if (!req || typeof req !== 'object') return null;
  if (verifiedRefreshSubjectCache.has(req)) {
    return verifiedRefreshSubjectCache.get(req);
  }

  let subject = null;
  const token = req.cookies?.[REFRESH_COOKIE];
  if (typeof token === 'string' && token.length > 0 && token.length <= MAX_REFRESH_TOKEN_LENGTH) {
    try {
      const payload = verifyRefreshToken(token);
      if (typeof payload?.sub === 'string' && payload.sub.trim()) {
        subject = payload.sub.trim();
      }
    } catch {
      subject = null;
    }
  }

  verifiedRefreshSubjectCache.set(req, subject);
  return subject;
};

export const hasVerifiedRefreshToken = (req) => Boolean(getVerifiedRefreshSubject(req));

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

// Isolate cryptographically verified session refreshes (keyed per verified subject + IP) from
// anonymous or invalid-cookie refresh probes (keyed per IP) so neither anonymous callers, forged
// cookies, nor other users behind a shared NAT IP can exhaust a signed-in user's refresh allowance.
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
    skip: (req) => !hasVerifiedRefreshToken(req),
    keyGenerator: (req) => {
      const subject = getVerifiedRefreshSubject(req) || 'anonymous';
      const ipKey = ipKeyGenerator(req.ip || req.socket?.remoteAddress || '');
      return `${subject}:${ipKey}`;
    },
    message: { success: false, message: 'Too many refresh requests, please try again later' },
  });

  const anonLimiter = rateLimit({
    windowMs,
    limit: anonLimit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: (req) => hasVerifiedRefreshToken(req),
    message: { success: false, message: 'Too many refresh requests, please try again later' },
  });

  return [cookieLimiter, anonLimiter];
};

export const apiReadLimiter = createApiReadLimiter();
export const apiWriteLimiter = createApiWriteLimiter();
export const authLimiter = createAuthLimiter();
export const refreshLimiter = createRefreshLimiter();
