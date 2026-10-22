import { NavLink, Outlet } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { Heart, MapPin, Package, User } from 'lucide-react';
import { Avatar } from '@/components/ui';
import { selectCurrentUser } from '@/features/auth/authSlice';

const LINKS = [
  { to: '/account/orders', label: 'Orders', icon: Package },
  { to: '/account/wishlist', label: 'Wishlist', icon: Heart },
  { to: '/account/addresses', label: 'Addresses', icon: MapPin },
  { to: '/account/profile', label: 'Profile', icon: User },
];

export default function AccountLayout() {
  const user = useSelector(selectCurrentUser);
  return (
    <main id="main" className="bg-cream">
      <div className="mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center gap-4">
          <Avatar name={user?.name} size="lg" />
          <div>
            <h1 className="font-serif text-3xl font-bold text-forest">My account</h1>
            <p className="text-sm text-ink-muted">{user?.email}</p>
          </div>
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
