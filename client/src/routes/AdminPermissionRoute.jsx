import { Navigate, Outlet } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { selectCurrentUser } from '@/features/auth/authSlice';
import { canAccessAdminSection } from '@/routes/adminRouteAccess';

export default function AdminPermissionRoute({ section }) {
  const user = useSelector(selectCurrentUser);

  if (!canAccessAdminSection(user, section)) {
    return <Navigate to="/admin" replace />;
  }

  return <Outlet />;
}
