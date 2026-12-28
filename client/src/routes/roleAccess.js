import { hasPermission } from '@/constants/roles';

export const canAccessRoleRoute = (user, { allowedRoles, requiredPermission } = {}) => {
  if (allowedRoles && !allowedRoles.includes(user?.role)) return false;
  if (requiredPermission && !hasPermission(user, requiredPermission)) return false;
  return Boolean(user);
};
