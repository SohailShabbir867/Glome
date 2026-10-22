import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { selectCurrentUser, selectIsAuthReady } from '@/features/auth/authSlice';
import { HOME_BY_ROLE } from '@/constants/roles';
import { PageLoader } from '@/components/ui';

// Usage in routes:
//   <RoleRoute allowedRoles={['admin']} />   only the owner
//   <RoleRoute />                            any signed-in user
// This only improves the experience (people are sent somewhere useful instead of seeing errors).
// The real protection is on the server, which checks the role on every request.
export default function RoleRoute({ allowedRoles }) {
  const user = useSelector(selectCurrentUser);
  const ready = useSelector(selectIsAuthReady);
  const location = useLocation();

  if (!ready) return <PageLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={HOME_BY_ROLE[user.role] || '/'} replace />;
  }
  return <Outlet />;
}
