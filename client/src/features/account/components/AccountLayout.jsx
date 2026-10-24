import { NavLink, Link, Outlet } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Heart, MapPin, Package, User, LayoutDashboard } from 'lucide-react';
import { Avatar } from '@/components/ui';
import { selectCurrentUser } from '@/features/auth/authSlice';
import { ROLES } from '@/constants/roles';

const LINKS = [
  { to: '/account/orders', label: 'Orders', icon: Package },
  { to: '/account/wishlist', label: 'Wishlist', icon: Heart },
  { to: '/account/addresses', label: 'Addresses', icon: MapPin },
  { to: '/account/profile', label: 'Profile', icon: User },
];

export default function AccountLayout() {
  const user = useSelector(selectCurrentUser);
  return (
    <main id="main" className="bg-cream min-h-screen">
      <div className="mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Avatar name={user?.name} size="lg" />
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="font-serif text-3xl font-bold text-forest">My account</h1>
                <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                  user?.role === ROLES.SUPER_ADMIN
                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                    : user?.role === ROLES.ADMIN
                    ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                    : user?.role === ROLES.SECURITY
                    ? 'bg-blue-100 text-blue-900 border border-blue-300'
                    : user?.role === ROLES.SALES
                    ? 'bg-purple-100 text-purple-900 border border-purple-300'
                    : 'bg-white text-forest border border-line'
                }`}>
                  {user?.role === ROLES.SUPER_ADMIN ? 'Super Admin' : user?.role || 'Member'}
                </span>
              </div>
              <p className="text-sm text-ink-muted">{user?.email}</p>
            </div>
          </div>

          {(user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN) && (
            <Link
              to="/admin"
              className="inline-flex items-center gap-2 rounded-xl bg-forest px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-forest-light transition-colors"
            >
              <LayoutDashboard className="h-4 w-4" />
              <span>Admin Dashboard</span>
            </Link>
          )}
          {user?.role === ROLES.SECURITY && (
            <Link
              to="/security"
              className="inline-flex items-center gap-2 rounded-xl bg-blue-900 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-blue-800 transition-colors"
            >
              <LayoutDashboard className="h-4 w-4" />
              <span>Security Dashboard</span>
            </Link>
          )}
          {user?.role === ROLES.SALES && (
            <Link
              to="/sales"
              className="inline-flex items-center gap-2 rounded-xl bg-purple-900 px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-purple-800 transition-colors"
            >
              <LayoutDashboard className="h-4 w-4" />
              <span>Sales Portal</span>
            </Link>
          )}
        </div>

        <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)]">
          <nav aria-label="Account" className="thin-scroll -mx-4 flex gap-1.5 overflow-x-auto px-4 lg:mx-0 lg:flex-col lg:px-0">
            {LINKS.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) =>
                  `flex h-11 shrink-0 items-center gap-2.5 rounded-full px-4 text-sm font-semibold transition-colors lg:rounded-xl ${
                    isActive ? 'bg-forest text-white' : 'bg-white text-forest ring-1 ring-line hover:ring-forest'
                  }`
                }
              >
                <Icon className="h-4 w-4" aria-hidden />
                {label}
              </NavLink>
            ))}
          </nav>
          <div className="min-w-0"><Outlet /></div>
        </div>
      </div>
    </main>
  );
}
