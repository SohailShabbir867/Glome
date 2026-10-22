import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useQueryClient } from '@tanstack/react-query';
import { Heart, LayoutDashboard, LogOut, Menu, Package, Search, ShoppingBag, User } from 'lucide-react';
import { toast } from 'sonner';
import { Drawer } from '@/components/ui';
import { logoutThunk, selectCurrentUser } from '@/features/auth/authSlice';
import { openDrawer, selectCartCount } from '@/features/cart/cartSlice';
import { HOME_BY_ROLE, ROLE_LABELS, isStaff } from '@/constants/roles';

const NAV = [
  { label: 'New', to: '/shop?sort=newest' },
  { label: 'Women', to: '/women' },
  { label: 'Men', to: '/men' },
  { label: 'Shoes', to: '/shoes' },
  { label: 'Accessories', to: '/accessories' },
  { label: 'Sale', to: '/shop?filter=sale', accent: true },
];

export default function Header() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const user = useSelector(selectCurrentUser);
  const count = useSelector(selectCartCount);

  const [menuOpen, setMenuOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [query, setQuery] = useState('');
  const userRef = useRef(null);

  useEffect(() => {
    setMenuOpen(false);
    setUserOpen(false);
  }, [location.pathname, location.search]);

  // Close the account menu on outside click or Escape.
  useEffect(() => {
    if (!userOpen) return undefined;
    const onDown = (e) => userRef.current && !userRef.current.contains(e.target) && setUserOpen(false);
    const onKey = (e) => e.key === 'Escape' && setUserOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [userOpen]);

  const search = (e) => {
    e.preventDefault();
    const q = query.trim();
    if (q) {
      navigate(`/shop?q=${encodeURIComponent(q)}`);
      setQuery('');
    }
  };

  const logout = async () => {
    await dispatch(logoutThunk());
    queryClient.clear();
    toast.success('You are signed out');
    navigate('/');
  };

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-[72px] max-w-7xl items-center gap-4 px-4 sm:px-6 lg:gap-8 lg:px-8">
        <button onClick={() => setMenuOpen(true)} aria-label="Open menu" className="-ml-2 grid h-11 w-11 place-items-center rounded-full hover:bg-forest/5 lg:hidden">
          <Menu className="h-6 w-6 text-forest" />
        </button>

        <Link to="/" className="font-serif text-3xl font-extrabold tracking-tight text-forest" aria-label="Glome home">Glome</Link>

        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {NAV.map((n) => (
            <NavLink
              key={n.label}
              to={n.to}
              className={({ isActive }) =>
                `flex h-10 items-center rounded-full px-4 text-sm font-semibold transition-colors ${
                  n.accent ? 'text-caramel hover:bg-caramel-light' : isActive && !n.to.includes('?') ? 'bg-forest/[0.07] text-forest' : 'text-forest hover:bg-forest/5'
                }`
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>

        <form onSubmit={search} role="search" className="relative ml-auto hidden max-w-xs flex-1 md:block">
          <label htmlFor="site-search" className="sr-only">Search products</label>
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-light" aria-hidden />
          <input
            id="site-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search shoes, shirts, brands"
            className="h-11 w-full rounded-full border border-line bg-cream pl-10 pr-4 text-sm placeholder:text-ink-light focus:border-forest focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest/15"
          />
        </form>

        <div className="ml-auto flex items-center gap-1 md:ml-0">
          <Link to="/shop" aria-label="Search" className="grid h-11 w-11 place-items-center rounded-full hover:bg-forest/5 md:hidden">
            <Search className="h-5 w-5 text-forest" />
          </Link>
          <Link to="/account/wishlist" aria-label="Wishlist" className="hidden h-11 w-11 place-items-center rounded-full hover:bg-forest/5 sm:grid">
            <Heart className="h-5 w-5 text-forest" />
          </Link>
          <button onClick={() => dispatch(openDrawer())} aria-label={`Open bag, ${count} item${count === 1 ? '' : 's'}`} className="relative grid h-11 w-11 place-items-center rounded-full hover:bg-forest/5">
            <ShoppingBag className="h-5 w-5 text-forest" />
            {count > 0 && (
              <span className="absolute right-0.5 top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-caramel px-1 text-xs font-bold text-white tabular">{count}</span>
            )}
          </button>

          {user ? (
            <div className="relative" ref={userRef}>
              <button
                onClick={() => setUserOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={userOpen}
                aria-label="Account menu"
                className="ml-1 grid h-11 w-11 place-items-center rounded-full bg-forest text-sm font-bold text-white hover:bg-forest-light"
              >
                {user.name[0].toUpperCase()}
              </button>
              {userOpen && (
                <div role="menu" className="anim-pop absolute right-0 top-14 w-64 overflow-hidden rounded-2xl border border-line bg-white shadow-pop">
                  <div className="border-b border-line px-4 py-3">
                    <p className="truncate font-semibold text-forest">{user.name}</p>
                    <p className="truncate text-xs text-ink-muted">{user.email} · {ROLE_LABELS[user.role]}</p>
                  </div>
                  <div className="p-1.5">
                    {isStaff(user) && <MenuLink to={HOME_BY_ROLE[user.role]} icon={LayoutDashboard}>Open dashboard</MenuLink>}
                    <MenuLink to="/account/orders" icon={Package}>My orders</MenuLink>
                    <MenuLink to="/account/wishlist" icon={Heart}>Wishlist</MenuLink>
                    <MenuLink to="/account/profile" icon={User}>Profile</MenuLink>
                    <button role="menuitem" onClick={logout} className="flex h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-danger hover:bg-danger-soft">
                      <LogOut className="h-4 w-4" aria-hidden /> Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <Link to="/login" className="ml-1 hidden h-11 items-center rounded-full bg-forest px-5 text-sm font-semibold text-white hover:bg-forest-light sm:inline-flex">Sign in</Link>
          )}
        </div>
      </div>

      <Drawer open={menuOpen} onClose={() => setMenuOpen(false)} title="Menu" side="left" width="max-w-xs">
        <nav aria-label="Mobile" className="p-4">
          <form onSubmit={search} role="search" className="mb-4">
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search products" aria-label="Search products" className="h-12 w-full rounded-full border border-line bg-cream px-5 text-sm focus:border-forest focus:outline-none" />
          </form>
          <ul>
            {NAV.map((n) => (
              <li key={n.label}>
                <Link to={n.to} className={`flex h-12 items-center rounded-xl px-3 text-base font-semibold hover:bg-forest/5 ${n.accent ? 'text-caramel' : 'text-forest'}`}>{n.label}</Link>
              </li>
            ))}
            <li><Link to="/account/wishlist" className="flex h-12 items-center rounded-xl px-3 text-base font-semibold text-forest hover:bg-forest/5">Wishlist</Link></li>
          </ul>
          {!user && <Link to="/login" className="mt-4 flex h-12 items-center justify-center rounded-full bg-forest text-sm font-semibold text-white">Sign in or create account</Link>}
        </nav>
      </Drawer>
    </header>
  );
}

function MenuLink({ to, icon: Icon, children }) {
  return (
    <Link role="menuitem" to={to} className="flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-forest hover:bg-cream">
      <Icon className="h-4 w-4 text-ink-muted" aria-hidden /> {children}
    </Link>
  );
}
