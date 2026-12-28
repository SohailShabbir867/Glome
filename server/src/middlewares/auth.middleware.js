import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.model.js';
import { USER_STATUS, ROLES, ROLE_LIST, hasPermission } from '../constants/roles.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const ROLE_SET = new Set(ROLE_LIST);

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

// 2) Does the logged-in person have the right role and permission?
// Accepts roles, role arrays (e.g. OWNER_ROLES), and module/action permission names.
// When both roles and permissions are given, callers must satisfy the role gate AND
// at least one required permission (unscoped admins fall back to DEFAULT_ROLE_PERMISSIONS).
export const authorize =
  (...allowed) =>
  (req, res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (req.user.role === ROLES.SUPER_ADMIN) return next();

    const flat = allowed.flat().filter((entry) => typeof entry === 'string');
    const allowedRoles = flat.filter((entry) => ROLE_SET.has(entry));
    const requiredPermissions = flat.filter((entry) => !ROLE_SET.has(entry));

    if (allowedRoles.length > 0 && !allowedRoles.includes(req.user.role)) {
      return next(ApiError.forbidden());
    }

    if (requiredPermissions.length > 0) {
      const hasPerm = requiredPermissions.some((key) => hasPermission(req.user, key));
      return hasPerm ? next() : next(ApiError.forbidden());
    }

    // Role-only gate: deny explicitly scoped admins who do not hold unscoped owner authority.
    if (allowedRoles.length > 0) {
      if (Array.isArray(req.user.permissions) && req.user.permissions.length > 0) {
        return next(ApiError.forbidden());
      }
      return next();
    }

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
