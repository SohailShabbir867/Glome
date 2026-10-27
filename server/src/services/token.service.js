import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env, isProduction } from '../config/env.js';

export const REFRESH_COOKIE = 'glome_refresh';

export const signAccessToken = (user) =>
  jwt.sign({ sub: user._id.toString(), role: user.role }, env.JWT_ACCESS_SECRET, {
    expiresIn: env.JWT_ACCESS_EXPIRES,
  });

export const signRefreshToken = (user, rememberMe = false) =>
  jwt.sign(
    // jti makes every refresh token unique, even when issued in the same second.
    { sub: user._id.toString(), jti: crypto.randomUUID(), rememberMe: Boolean(rememberMe) },
    env.JWT_REFRESH_SECRET,
    { expiresIn: rememberMe ? '30d' : env.JWT_REFRESH_EXPIRES },
  );

export const verifyRefreshToken = (token) => jwt.verify(token, env.JWT_REFRESH_SECRET);

// We store only a hash of each refresh token, so a database leak does not leak sessions.
export const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

export const randomToken = () => crypto.randomBytes(32).toString('hex');

const sevenDays = 7 * 24 * 60 * 60 * 1000;
const thirtyDays = 30 * 24 * 60 * 60 * 1000;

export const getRefreshCookieOptions = (rememberMe = false) => ({
  httpOnly: true,
  secure: isProduction,
  sameSite: 'lax',
  path: '/api/v1/auth',
  maxAge: rememberMe ? thirtyDays : sevenDays,
});

export const refreshCookieOptions = getRefreshCookieOptions(false);

export const refreshExpiryDate = (rememberMe = false) =>
  new Date(Date.now() + (rememberMe ? thirtyDays : sevenDays));

