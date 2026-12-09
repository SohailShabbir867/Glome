import { useState, useEffect, useRef, useMemo } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bell,
  CalendarDays,
  Check,
  ChevronRight,
  ExternalLink,
  LogOut,
  Menu,
  Search,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { get, post } from '@/lib/api';
import { selectCurrentUser, logoutSession } from '@/features/auth/authSlice';
import { ROLES, ROLE_LABELS, hasPermission } from '@/constants/roles';
import { ADMIN_NAV_GROUPS } from '@/features/dashboard/nav';

const DK = '#012D1D';
const BTN = '#8E4E14';
const ACC = '#FFAB69';
const CR = '#F7F4EF';
const BORDER = '#E8E2D9';

export default function DashboardLayout() {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const user = useSelector(selectCurrentUser);

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isSidebarHovered, setIsSidebarHovered] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const searchInputRef = useRef(null);

  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;
  const displayName = user?.name || (isSuperAdmin ? 'Super Admin' : 'Store Admin');
  const displayRole = ROLE_LABELS[user?.role] || 'Store Administrator';

  // Global Ctrl+K / Cmd+K shortcut for admin quick navigation & order lookup
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchFocused(true);
      } else if (e.key === 'Escape') {
        setSearchFocused(false);
        setShowNotifications(false);
        setShowProfileMenu(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Notifications stream
  const { data: notifData, refetch: refetchNotifs } = useQuery({
    queryKey: ['account-notifications'],
    queryFn: async () => {
      const res = await get('/account/notifications');
      return res.data;
    },
    refetchInterval: 45 * 1000,
    enabled: Boolean(user),
  });

  const markAllRead = useMutation({
    mutationFn: () => post('/account/notifications/read-all'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['account-notifications'] });
      refetchNotifs();
    },
  });

  const notifications = notifData?.items || notifData?.notifications || [];
  const unreadCount =
    notifData?.unreadCount ??
    notifications.filter((n) => !n.read && !n.isRead).length;

  // Live queue badge counts from unified admin analytics
  const { data: dashSnapshot } = useQuery({
    queryKey: ['admin-dashboard', 'badges'],
    queryFn: async () => {
      const res = await get('/staff/analytics/admin', { params: { range: '7d' } });
      return res.data || null;
    },
    refetchInterval: 60 * 1000,
    staleTime: 30 * 1000,
    enabled: Boolean(user),
  });

  const badgeCounts = useMemo(() => {
    const q = dashSnapshot?.queue || {};
    const inv = dashSnapshot?.inventory || {};
    return {
      openOrders: (q.toConfirm || 0) + (q.toPack || 0) + (q.toShip || 0),
      exchanges: q.exchangesOpen || 0,
      lowStock: (inv.lowStock || 0) + (inv.outOfStock || 0),
      unreadChat: q.messagesOpen || 0,
    };
  }, [dashSnapshot]);

  // Filter nav groups according to role & permissions
  const visibleGroups = useMemo(
    () =>
      ADMIN_NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => hasPermission(user, item.permissionKey)),
      })).filter((group) => group.items.length > 0),
    [user],
  );

  const flatVisibleItems = useMemo(
    () => visibleGroups.flatMap((g) => g.items),
    [visibleGroups],
  );

  const quickSearchMatches = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return flatVisibleItems.slice(0, 6);
    return flatVisibleItems.filter((item) =>
      item.label.toLowerCase().includes(q),
    );
  }, [searchTerm, flatVisibleItems]);

  const activeNavLabel = useMemo(() => {
    const match = flatVisibleItems.find((item) =>
      item.end
        ? location.pathname === item.to
        : location.pathname.startsWith(item.to),
    );
    return match?.label || 'Admin Dashboard';
  }, [flatVisibleItems, location.pathname]);

  const handleSearchSubmit = (e) => {
    e?.preventDefault();
    const q = searchTerm.trim();
    if (!q) return;
    if (quickSearchMatches.length === 1) {
      navigate(quickSearchMatches[0].to);
    } else {
      navigate(`/admin/orders?q=${encodeURIComponent(q)}`);
    }
    setSearchFocused(false);
    setSearchTerm('');
  };

  const handleSignOut = async () => {
    setMobileSidebarOpen(false);
    setShowProfileMenu(false);
    await dispatch(logoutSession());
    toast.success('Signed out of Admin Portal.');
    navigate('/login', { replace: true });
  };

  const isPathActive = (item) =>
    item.end
      ? location.pathname === item.to
      : location.pathname === item.to ||
        location.pathname.startsWith(`${item.to}/`) ||
        (item.to === '/admin/offers' && location.pathname.startsWith('/admin/coupons'));

  return (
    <div className="min-h-screen flex" style={{ backgroundColor: CR }}>
      {/* Desktop Collapsible Forest Sidebar */}
      <aside
        onMouseEnter={() => setIsSidebarHovered(true)}
        onMouseLeave={() => setIsSidebarHovered(false)}
        className={`hidden lg:flex flex-col shrink-0 sticky top-0 h-screen z-30 transition-all duration-300 ease-out border-r border-white/10 shadow-xl ${
          isSidebarHovered ? 'w-64' : 'w-20'
        }`}
        style={{ backgroundColor: DK }}
      >
        {/* Brand Header */}
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
          <Link to="/admin" className="flex items-center gap-3 overflow-hidden">
            <div
              className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0 shadow-sm font-serif text-xl font-bold"
              style={{ backgroundColor: ACC, color: DK }}
            >
              G
            </div>
            <div
              className={`transition-opacity duration-200 whitespace-nowrap ${
                isSidebarHovered ? 'opacity-100' : 'opacity-0 w-0 overflow-hidden'
              }`}
            >
              <p className="font-serif text-lg font-bold text-white leading-tight tracking-tight">
                Glome Admin
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.18em]" style={{ color: ACC }}>
                Store Command
              </p>
            </div>
          </Link>
        </div>

        {/* Grouped Navigation Links */}
        <nav className="flex-1 overflow-y-auto thin-scroll py-4 px-3 space-y-5" aria-label="Admin navigation">
          {visibleGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              {isSidebarHovered && (
                <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-white/45 whitespace-nowrap">
                  {group.title}
                </p>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = isPathActive(item);
                const badgeVal = item.badgeKey ? badgeCounts[item.badgeKey] : 0;

                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    title={!isSidebarHovered ? item.label : undefined}
                    className={`group relative flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all duration-150 ${
                      active
                        ? 'text-white shadow-sm'
                        : 'text-white/70 hover:text-white hover:bg-white/8'
                    }`}
                    style={active ? { backgroundColor: `${ACC}24`, color: ACC } : undefined}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Icon
                        className="h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105"
                        style={{ color: active ? ACC : 'rgba(255,255,255,0.72)' }}
                      />
                      <span
                        className={`truncate transition-opacity duration-200 ${
                          isSidebarHovered ? 'opacity-100' : 'opacity-0 w-0 overflow-hidden'
                        }`}
                      >
                        {item.label}
                      </span>
                    </div>

                    {badgeVal > 0 && isSidebarHovered && (
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold tabular shrink-0"
                        style={
                          active
                            ? { backgroundColor: ACC, color: DK }
                            : { backgroundColor: '#ef4444', color: '#ffffff' }
                        }
                      >
                        {badgeVal > 99 ? '99+' : badgeVal}
                      </span>
                    )}

                    {badgeVal > 0 && !isSidebarHovered && (
                      <span
                        className="absolute top-2 right-2 h-2 w-2 rounded-full ring-2 ring-[#012D1D]"
                        style={{ backgroundColor: ACC }}
                      />
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom Storefront Link + Sign Out */}
        <div className="p-3 border-t border-white/10 space-y-2 shrink-0">
          <Link
            to="/"
            title="Visit Storefront"
            className="flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold text-white/75 hover:text-white hover:bg-white/10 transition-colors"
          >
            <ExternalLink className="h-4 w-4 shrink-0" style={{ color: ACC }} />
            <span
              className={`whitespace-nowrap transition-opacity duration-200 ${
                isSidebarHovered ? 'opacity-100' : 'opacity-0 w-0 overflow-hidden'
              }`}
            >
              View Live Store
            </span>
          </Link>

          <div className="flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-white/6 border border-white/10">
            <div
              className="h-8 w-8 rounded-full flex items-center justify-center font-bold text-xs shrink-0 uppercase"
              style={{ backgroundColor: ACC, color: DK }}
            >
              {displayName.charAt(0)}
            </div>
            {isSidebarHovered && (
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-white truncate">{displayName}</p>
                <p className="text-[10px] text-white/60 truncate">{displayRole}</p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleSignOut}
            title="Sign Out"
            className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold text-rose-300 hover:text-rose-200 hover:bg-rose-500/15 transition-colors cursor-pointer"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span
              className={`whitespace-nowrap transition-opacity duration-200 ${
                isSidebarHovered ? 'opacity-100' : 'opacity-0 w-0 overflow-hidden'
              }`}
            >
              Sign Out
            </span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Sticky Header */}
        <header
          className="sticky top-0 z-20 h-16 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 bg-white/85 backdrop-blur-md border-b"
          style={{ borderColor: BORDER }}
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden inline-flex items-center justify-center h-10 w-10 rounded-xl border bg-white text-[#012D1D] hover:bg-[#FAF7F2] cursor-pointer"
              style={{ borderColor: BORDER }}
            >
              <Menu className="h-5 w-5" />
            </button>

            <div className="hidden sm:flex items-center gap-2 text-xs text-[#596b63] shrink-0">
              <span className="font-semibold text-[#012D1D]">Admin</span>
              <ChevronRight className="h-3.5 w-3.5 text-[#8a9c94]" />
              <span className="font-medium text-[#596b63]">{activeNavLabel}</span>
            </div>

            {/* Search Bar with Ctrl+K */}
            <div className="relative flex-1 max-w-md ml-0 sm:ml-4">
              <form onSubmit={handleSearchSubmit}>
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-[#8a9c94] pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchTerm}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Jump to page or search orders… (Ctrl+K)"
                  className="w-full h-10 pl-10 pr-16 rounded-xl border bg-[#FAF7F2]/80 text-xs sm:text-sm text-[#012D1D] placeholder-[#8a9c94] focus:outline-none focus:bg-white focus:border-[#012D1D] transition-all"
                  style={{ borderColor: BORDER }}
                />
                <kbd className="hidden md:inline-flex items-center gap-0.5 absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 text-[10px] font-mono font-medium text-[#596b63] bg-white border border-[#E8E2D9] rounded-md">
                  Ctrl K
                </kbd>
              </form>

              <AnimatePresence>
                {searchFocused && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.14 }}
                    className="absolute left-0 right-0 mt-2 rounded-2xl bg-white border shadow-xl p-2 z-50"
                    style={{ borderColor: BORDER }}
                  >
                    <p className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#8a9c94]">
                      {searchTerm.trim() ? 'Matching Admin Views' : 'Quick Shortcuts'}
                    </p>
                    {quickSearchMatches.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.to}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            navigate(item.to);
                            setSearchFocused(false);
                            setSearchTerm('');
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium text-[#012D1D] hover:bg-[#FAF7F2] transition-colors cursor-pointer"
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon className="h-3.5 w-3.5 text-[#8E4E14]" />
                            {item.label}
                          </span>
                          <span className="text-[10px] font-mono text-[#8a9c94]">{item.to}</span>
                        </button>
                      );
                    })}
                    {searchTerm.trim() && (
                      <button
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleSearchSubmit();
                        }}
                        className="w-full flex items-center gap-2 px-3 py-2 mt-1 border-t border-[#E8E2D9] text-xs font-semibold text-[#8E4E14] hover:bg-[#fff5ee] rounded-b-xl cursor-pointer"
                      >
                        <Search className="h-3.5 w-3.5" />
                        Search orders for &ldquo;{searchTerm.trim()}&rdquo;
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Right Action Cluster */}
          <div className="flex items-center gap-2.5 shrink-0">
            {/* Quick Stock & Offer Shortcuts */}
            <Link
              to="/admin/inventory"
              className="hidden xl:inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold text-[#012D1D] bg-[#FAF7F2] hover:bg-[#f2eee7] transition-colors"
              style={{ borderColor: BORDER }}
            >
              <span>Manage Stock</span>
              {badgeCounts.lowStock > 0 && (
                <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 tabular">
                  {badgeCounts.lowStock}
                </span>
              )}
            </Link>

            <Link
              to="/admin/offers"
              className="hidden xl:inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold text-white shadow-xs transition-all hover:brightness-110"
              style={{ backgroundColor: BTN }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Put Offer</span>
            </Link>

            {/* Date Indicator */}
            <div
              className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium text-[#596b63] bg-[#FAF7F2]"
              style={{ borderColor: BORDER }}
            >
              <CalendarDays className="h-3.5 w-3.5 text-[#8E4E14]" />
              <span>
                {new Date().toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </span>
            </div>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowNotifications((prev) => !prev);
                  setShowProfileMenu(false);
                }}
                aria-label="Notifications"
                className="relative flex h-10 w-10 items-center justify-center rounded-xl border bg-white text-[#012D1D] hover:bg-[#FAF7F2] transition-colors cursor-pointer"
                style={{ borderColor: BORDER }}
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span
                    className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-bold flex items-center justify-center text-white tabular shadow-xs"
                    style={{ backgroundColor: BTN }}
                  >
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {showNotifications && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white border shadow-2xl overflow-hidden z-50"
                    style={{ borderColor: BORDER }}
                  >
                    <div className="px-4 py-3 border-b flex items-center justify-between" style={{ borderColor: BORDER }}>
                      <div>
                        <p className="text-xs font-bold text-[#012D1D]">Notifications</p>
                        <p className="text-[11px] text-[#596b63]">{unreadCount} unread updates</p>
                      </div>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => markAllRead.mutate()}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8E4E14] hover:underline cursor-pointer"
                        >
                          <Check className="h-3 w-3" />
                          Mark all read
                        </button>
                      )}
                    </div>

                    <div className="max-h-72 overflow-y-auto thin-scroll divide-y" style={{ borderColor: BORDER }}>
                      {notifications.length === 0 ? (
                        <div className="p-6 text-center text-xs text-[#596b63]">
                          All caught up — no recent alerts.
                        </div>
                      ) : (
                        notifications.slice(0, 8).map((n) => (
                          <button
                            key={n._id}
                            type="button"
                            onClick={() => {
                              setShowNotifications(false);
                              if (n.link) navigate(n.link);
                            }}
                            className={`w-full text-left px-4 py-3 hover:bg-[#FAF7F2] transition-colors cursor-pointer ${
                              !n.read && !n.isRead ? 'bg-[#fffaf4]' : ''
                            }`}
                          >
                            <p className="text-xs font-semibold text-[#012D1D]">{n.title}</p>
                            {n.body && (
                              <p className="text-[11px] text-[#596b63] mt-0.5 line-clamp-2">{n.body}</p>
                            )}
                          </button>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowProfileMenu((prev) => !prev);
                  setShowNotifications(false);
                }}
                className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1.5 rounded-xl border bg-white hover:bg-[#FAF7F2] transition-colors cursor-pointer"
                style={{ borderColor: BORDER }}
              >
                <div
                  className="h-7 w-7 rounded-lg flex items-center justify-center text-xs font-bold uppercase"
                  style={{ backgroundColor: DK, color: ACC }}
                >
                  {displayName.charAt(0)}
                </div>
                <div className="hidden sm:block text-left">
                  <p className="text-xs font-bold text-[#012D1D] leading-none">{displayName}</p>
                  <p className="text-[10px] text-[#596b63] mt-0.5 leading-none">{displayRole}</p>
                </div>
              </button>

              <AnimatePresence>
                {showProfileMenu && (
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 6, scale: 0.98 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-56 rounded-2xl bg-white border shadow-2xl p-1.5 z-50"
                    style={{ borderColor: BORDER }}
                  >
                    <div className="px-3 py-2 border-b mb-1" style={{ borderColor: BORDER }}>
                      <p className="text-xs font-bold text-[#012D1D] truncate">{displayName}</p>
                      <p className="text-[11px] text-[#596b63] truncate">{user?.email}</p>
                    </div>
                    <Link
                      to="/account/profile"
                      onClick={() => setShowProfileMenu(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-[#012D1D] hover:bg-[#FAF7F2]"
                    >
                      <UserIcon className="h-3.5 w-3.5 text-[#596b63]" />
                      Account Profile
                    </Link>
                    <Link
                      to="/"
                      onClick={() => setShowProfileMenu(false)}
                      className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-[#012D1D] hover:bg-[#FAF7F2]"
                    >
                      <ExternalLink className="h-3.5 w-3.5 text-[#596b63]" />
                      Visit Storefront
                    </Link>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main id="main" className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <div key={location.pathname} className="anim-fade">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileSidebarOpen(false)}
              className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            />

            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 260 }}
              className="relative w-72 max-w-[85vw] h-full flex flex-col z-10 shadow-2xl"
              style={{ backgroundColor: DK }}
            >
              <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
                <div className="flex items-center gap-2.5">
                  <div
                    className="h-9 w-9 rounded-xl flex items-center justify-center font-serif text-lg font-bold"
                    style={{ backgroundColor: ACC, color: DK }}
                  >
                    G
                  </div>
                  <div>
                    <p className="font-serif text-base font-bold text-white leading-tight">Glome Admin</p>
                    <p className="text-[10px] uppercase tracking-wider" style={{ color: ACC }}>
                      {displayRole}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(false)}
                  aria-label="Close navigation menu"
                  className="p-2 rounded-lg text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto thin-scroll p-3 space-y-5">
                {visibleGroups.map((group) => (
                  <div key={group.title} className="space-y-1">
                    <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-[0.16em] text-white/45">
                      {group.title}
                    </p>
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active = isPathActive(item);
                      const badgeVal = item.badgeKey ? badgeCounts[item.badgeKey] : 0;

                      return (
                        <Link
                          key={item.to}
                          to={item.to}
                          onClick={() => setMobileSidebarOpen(false)}
                          className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition-all ${
                            active ? 'shadow-sm' : 'text-white/75 hover:bg-white/8 hover:text-white'
                          }`}
                          style={active ? { backgroundColor: `${ACC}24`, color: ACC } : undefined}
                        >
                          <div className="flex items-center gap-3">
                            <Icon
                              className="h-4 w-4 shrink-0"
                              style={{ color: active ? ACC : 'rgba(255,255,255,0.72)' }}
                            />
                            <span>{item.label}</span>
                          </div>
                          {badgeVal > 0 && (
                            <span
                              className="px-2 py-0.5 rounded-full text-[10px] font-bold tabular"
                              style={
                                active
                                  ? { backgroundColor: ACC, color: DK }
                                  : { backgroundColor: '#ef4444', color: '#ffffff' }
                              }
                            >
                              {badgeVal}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                ))}
              </div>

              <div className="p-4 border-t border-white/10 space-y-2">
                <Link
                  to="/"
                  onClick={() => setMobileSidebarOpen(false)}
                  className="w-full flex items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-semibold text-white bg-white/10 hover:bg-white/15"
                >
                  <ExternalLink className="h-4 w-4" style={{ color: ACC }} />
                  <span>View Live Store</span>
                </Link>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full flex items-center justify-center gap-2 rounded-xl py-2.5 min-h-[44px] text-xs font-bold text-rose-300 bg-white/5 hover:bg-rose-500/20 border border-rose-500/30 transition-all cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
