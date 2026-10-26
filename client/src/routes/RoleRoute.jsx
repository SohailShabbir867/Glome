import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { selectCurrentUser, selectIsAuthReady } from '@/features/auth/authSlice';
import { HOME_BY_ROLE } from '@/constants/roles';

// Usage in routes:
//   <RoleRoute allowedRoles={ADMIN_ROLES} />   -> only admin and super admin
//   <RoleRoute />                              -> any logged-in user
// This only improves the user experience. The REAL protection is on the server.
export default function RoleRoute({ allowedRoles }) {
  const user = useSelector(selectCurrentUser);
  const isAuthReady = useSelector(selectIsAuthReady);
  const location = useLocation();

  if (!isAuthReady) {
    return (
      <div className="grid min-h-screen place-items-center bg-[#faf7f2]">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#0b3b2c] border-t-transparent" />
          <span className="text-xs font-semibold text-[#596b63]">Verifying session...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (user.mustChangePassword && location.pathname !== '/first-login' && location.pathname !== '/force-change-password') {
    return <Navigate to="/first-login" replace />;
  }

  if (allowedRoles) {
    const isRoleAllowed = allowedRoles.includes(user.role);
    // Also allow access if staff member has custom assigned permissions for that portal
    const hasElevatedStaffAccess =
      Array.isArray(user.permissions) &&
      user.permissions.some((p) =>
        ['products', 'inventory', 'reports', 'discounts', 'orders'].includes(p)
      );

    if (!isRoleAllowed && !hasElevatedStaffAccess) {
      return <Navigate to={HOME_BY_ROLE[user.role] || '/'} replace />;
    }
  }

  return <Outlet />;
}
