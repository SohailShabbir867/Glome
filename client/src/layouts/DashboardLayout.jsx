import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useQueryClient } from '@tanstack/react-query';
import { ExternalLink, LogOut, Menu } from 'lucide-react';
import { Avatar, Drawer } from '@/components/ui';
import { logoutThunk, selectCurrentUser } from '@/features/auth/authSlice';
import { ROLE_LABELS } from '@/constants/roles';
import NotificationBell from '@/features/dashboard/NotificationBell';
import { ADMIN_NAV, SALES_NAV } from '@/features/dashboard/nav';

function SidebarContent({ nav, onNavigate }) {
  return (
    <nav aria-label="Dashboard" className="flex-1 space-y-6 overflow-y-auto px-3 py-5 thin-scroll">
      {nav.map((group, i) => (
        <div key={group.title || i}>
          {group.title && <p className="mb-1.5 px-3 text-xs font-semibold text-white/50">{group.title}</p>}
          <ul className="space-y-0.5">
            {group.items.map(({ to, label, icon: Icon, end }) => (
              <li key={to}>
                <NavLink
                  to={to}
                  end={end}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    `flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors ${
                      isActive ? 'bg-white text-forest' : 'text-white/80 hover:bg-white/10 hover:text-white'
                    }`
                  }
                >
                  <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
                  {label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

// One shell for both staff roles. The sidebar changes with the role; the screens decide for themselves
// what each role may do, and the server enforces it.
export default function DashboardLayout() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const user = useSelector(selectCurrentUser);
  const [menuOpen, setMenuOpen] = useState(false);

  const nav = user.role === 'admin' ? ADMIN_NAV : SALES_NAV;

  useEffect(() => setMenuOpen(false), [location.pathname]);

  const current = nav.flatMap((g) => g.items).find((i) => (i.end ? location.pathname === i.to : location.pathname.startsWith(i.to)));

  const logout = async () => {
    await dispatch(logoutThunk());
    queryClient.clear();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-cream lg:grid lg:grid-cols-[260px_minmax(0,1fr)]">
      <aside className="no-print sticky top-0 hidden h-screen flex-col bg-forest lg:flex">
        <Link to="/" className="px-6 pb-2 pt-6 font-serif text-3xl font-extrabold tracking-tight text-white">Glome</Link>
        <p className="px-6 pb-1 text-sm text-white/60">{user.role === 'admin' ? 'Owner dashboard' : 'Sales dashboard'}</p>
        <SidebarContent nav={nav} />
        <div className="border-t border-white/10 p-4">
          <div className="flex items-center gap-3">
            <Avatar name={user.name} className="bg-white/15" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{user.name}</p>
              <p className="text-xs text-white/60">{ROLE_LABELS[user.role]}</p>
            </div>
            <button onClick={logout} aria-label="Sign out" className="grid h-10 w-10 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white">
              <LogOut className="h-[18px] w-[18px]" />
            </button>
          </div>
        </div>
      </aside>

      <div className="min-w-0">
        <header className="no-print sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-line bg-white/90 px-4 backdrop-blur sm:px-6">
          <button onClick={() => setMenuOpen(true)} aria-label="Open menu" className="-ml-2 grid h-11 w-11 place-items-center rounded-full hover:bg-forest/5 lg:hidden">
            <Menu className="h-6 w-6 text-forest" />
          </button>
          <p className="font-serif text-xl font-bold text-forest">{current?.label || 'Dashboard'}</p>
          <div className="ml-auto flex items-center gap-1">
            <Link to="/" target="_blank" className="hidden h-10 items-center gap-1.5 rounded-full px-4 text-sm font-semibold text-forest hover:bg-forest/5 sm:flex">
              View store <ExternalLink className="h-4 w-4" aria-hidden />
            </Link>
            <NotificationBell />
          </div>
        </header>

        <main id="main" className="mx-auto max-w-[1400px] p-4 pb-16 sm:p-6">
          <Outlet />
        </main>
      </div>

      <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} title="Menu" side="left" width="max-w-xs">
        <div className="flex h-full flex-col bg-forest">
          <SidebarContent nav={nav} onNavigate={() => setMenuOpen(false)} />
          <div className="border-t border-white/10 p-4">
            <button onClick={logout} className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-white/80 hover:bg-white/10"><LogOut className="h-[18px] w-[18px]" /> Sign out</button>
          </div>
        </div>
      </Drawer>
    </div>
  );
}
