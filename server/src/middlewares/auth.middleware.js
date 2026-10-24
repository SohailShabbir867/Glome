import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.model.js';
import { USER_STATUS, ROLES, hasPermission } from '../constants/roles.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const extractToken = (req) => {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.split(' ')[1];
  return req.cookies?.accessToken || null;
};

// 1) Is the person logged in?
export const protect = asyncHandler(async (req, res, next) => {
  const token = extractToken(req);
  if (!token) throw ApiError.unauthorized();

  const payload = jwt.verify(token, env.JWT_ACCESS_SECRET);

  const user = await User.findById(payload.sub);
  if (!user) throw ApiError.unauthorized('User no longer exists');
  if (user.status === USER_STATUS.BLOCKED) throw ApiError.forbidden('Your account is blocked');
  if (user.changedPasswordAfter(payload.iat)) {
    throw ApiError.unauthorized('Password was changed, please log in again');
  }

  req.user = user;
  next();
});

// 2) Does the logged-in person have the right role or permission?
// Accepts roles, role arrays (e.g. SALES_ROLES), and module permission names.
export const authorize =
  (...allowed) =>
  (req, res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (req.user.role === ROLES.SUPER_ADMIN) return next();

    const flat = allowed.flat();
    if (flat.includes(req.user.role)) return next();

    const hasPerm = flat.some((key) => typeof key === 'string' && hasPermission(req.user, key));
    if (hasPerm) return next();

    return next(ApiError.forbidden());
  };

// Enforce specific module permissions
export const permit =
  (...requiredPermissions) =>
  (req, res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (req.user.role === ROLES.SUPER_ADMIN) return next();
    const hasPerm = requiredPermissions.flat().some((p) => hasPermission(req.user, p));
    if (!hasPerm) return next(ApiError.forbidden());
    return next();
  };

// Like `protect`, but anonymous visitors are allowed through (req.user stays undefined).
// Used by the contact form, which logged-in customers and guests can both use.
export const optionalAuth = asyncHandler(async (req, res, next) => {
  const token = extractToken(req);
  if (!token) return next();
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET);
    const user = await User.findById(payload.sub);
    if (user && user.status !== USER_STATUS.BLOCKED && !user.changedPasswordAfter(payload.iat)) {
      req.user = user;
    }
  } catch {
    // An expired or invalid token simply means "treat as a guest".
  }
  return next();
});
