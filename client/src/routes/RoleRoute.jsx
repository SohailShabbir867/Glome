import SessionStatus from '@/features/auth/components/SessionStatus';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { selectCurrentUser, selectIsAuthReady } from '@/features/auth/authSlice';
import { HOME_BY_ROLE } from '@/constants/roles';
import { canAccessRoleRoute } from '@/routes/roleAccess';

// Usage in routes:
//   <RoleRoute allowedRoles={ADMIN_ROLES} />   -> only admin and super admin
//   <RoleRoute />                              -> any logged-in user
// This only improves the user experience. The REAL protection is on the server.
export default function RoleRoute({ allowedRoles, requiredPermission }) {
  const user = useSelector(selectCurrentUser);
  const isAuthReady = useSelector(selectIsAuthReady);
  const location = useLocation();

  if (!isAuthReady) {
    return <SessionStatus embedded={!allowedRoles} />;
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (user.mustChangePassword && location.pathname !== '/first-login' && location.pathname !== '/force-change-password') {
    return <Navigate to="/first-login" replace />;
  }

  if (!canAccessRoleRoute(user, { allowedRoles, requiredPermission })) {
    return <Navigate to={HOME_BY_ROLE[user.role] || '/'} replace />;
  }

  return <Outlet />;
}
