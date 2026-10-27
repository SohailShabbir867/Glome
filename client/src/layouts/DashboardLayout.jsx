import { useState, useEffect, useRef } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  Layers,
  Users,
  UserCheck,
  MessageSquare,
  FileText,
  CreditCard,
  Percent,
  Settings,
  Search,
  Calendar,
  Bell,
  Menu,
  X,
  ChevronDown,
  Box,
  Truck,
  RotateCcw,
  Sparkles,
  ArrowRightLeft,
  Camera,
  Film,
  Server,
  Workflow,
  ShieldCheck,
  LogOut,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  selectCurrentUser,
  selectOriginalUser,
  selectIsImpersonating,
  stopImpersonation,
  logoutSession,
} from '@/features/auth/authSlice';
import {
  ROLES,
  ROLE_LABELS,
  ADMIN_ROLES,
  SALES_ROLES,
  SECURITY_ROLES,
  hasPermission,
} from '@/constants/roles';
import { useQuery, useMutation } from '@tanstack/react-query';
import { get, post } from '@/lib/api';
import { timeAgo } from '@/lib/format';

export default function DashboardLayout({ title: _title }) {
  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const user = useSelector(selectCurrentUser);
  const originalUser = useSelector(selectOriginalUser);
  const isImpersonating = useSelector(selectIsImpersonating);

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [isSidebarHovered, setIsSidebarHovered] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const searchInputRef = useRef(null);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        setSearchDropdownOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleSearchSubmit = (e, customTarget) => {
    if (e) e.preventDefault();
    const query = searchQuery.trim();
    if (!query) return;
    setSearchDropdownOpen(false);
    searchInputRef.current?.blur();
    if (customTarget) {
      navigate(`${customTarget}?q=${encodeURIComponent(query)}`);
    } else {
      const basePath = location.pathname.startsWith('/sales') ? '/sales/orders' : '/admin/orders';
      navigate(`${basePath}?q=${encodeURIComponent(query)}`);
    }
  };

  const { data: notifData, refetch: refetchNotifs } = useQuery({
    queryKey: ['staff-notifications'],
    queryFn: async () => {
      try {
        const res = await get('/account/notifications');
        return res?.data || { items: [], unread: 0 };
      } catch {
        return { items: [], unread: 0 };
      }
    },
    refetchInterval: 30000,
  });

  const notifications = Array.isArray(notifData)
    ? notifData
    : Array.isArray(notifData?.items)
      ? notifData.items
      : [];
  const unreadCount =
    typeof notifData?.unread === 'number'
      ? notifData.unread
      : notifications.filter((n) => !n.read).length;

  const markAllRead = useMutation({
    mutationFn: () => post('/account/notifications/read-all'),
    onSuccess: () => refetchNotifs(),
  });

  // RoomBridge Exact Design Tokens
  const DK = '#012D1D'; // Obsidian Dark Green
  const BTN = '#8E4E14'; // Cognac Leather / Warm Brown
  const ACC = '#FFAB69'; // Peach Gold Accent
  const CR = '#F7F4EF'; // Cream Background
  const BORDER = '#E8E2D9'; // Stone Warm Border

  const isSuperAdmin = user?.role === ROLES.SUPER_ADMIN;
  const isAdmin =
    user?.role === ROLES.ADMIN ||
    user?.role === ROLES.SUPER_ADMIN ||
    user?.role === ROLES.INVENTORY_MANAGER;
  const isAdminPortal = location.pathname.startsWith('/admin');
  const isSecurityPortal = location.pathname.startsWith('/security');

  // Admin Navigation Menu with Granular Permission Keys
  const adminNav = [
    { label: 'Overview', path: '/admin', icon: LayoutDashboard, permissionKey: 'dashboard' },
    { label: 'Orders', path: '/admin/orders', icon: ShoppingBag, permissionKey: 'orders' },
    { label: 'Exchanges', path: '/admin/exchanges', icon: RotateCcw, permissionKey: 'exchanges' },
    { label: 'Products', path: '/admin/products', icon: Package, permissionKey: 'products' },
    { label: 'Inventory', path: '/admin/inventory', icon: Layers, permissionKey: 'inventory' },
    { label: 'Reviews', path: '/admin/reviews', icon: Sparkles, permissionKey: 'reviews' },
    { label: 'Customers', path: '/admin/customers', icon: Users, permissionKey: 'customers' },
    { label: 'Messages', path: '/admin/messages', icon: MessageSquare, permissionKey: 'messages' },
    { label: 'Campaigns', path: '/admin/campaigns', icon: Workflow, permissionKey: 'marketing' },
    { label: 'Automations', path: '/admin/automations', icon: Workflow, permissionKey: 'automations' },
    { label: 'Coupons', path: '/admin/coupons', icon: Percent, permissionKey: 'discounts' },
    { label: 'Reports', path: '/admin/reports', icon: FileText, permissionKey: 'reports' },
    { label: 'Team', path: '/admin/team', icon: UserCheck, permissionKey: 'staff' },
    { label: 'Activity Log', path: '/admin/activity', icon: Box, permissionKey: 'reports' },
    { label: 'Settings', path: '/admin/settings', icon: Settings, permissionKey: 'settings' },
    { label: 'Security Station', path: '/security', icon: ShieldCheck, permissionKey: 'security' },
  ];

  // Salesman Navigation Menu with Granular Permission Keys
  const salesNav = [
    { label: 'Today', path: '/sales', icon: LayoutDashboard, permissionKey: 'dashboard' },
    { label: 'Orders', path: '/sales/orders', icon: ShoppingBag, permissionKey: 'orders' },
    { label: 'Exchanges', path: '/sales/exchanges', icon: RotateCcw, permissionKey: 'exchanges' },
    { label: 'Customers', path: '/sales/customers', icon: Users, permissionKey: 'customers' },
    { label: 'Messages', path: '/sales/messages', icon: MessageSquare, permissionKey: 'messages' },
    { label: 'Inventory', path: '/sales/inventory', icon: Layers, permissionKey: 'inventory' },
    { label: 'Settings', path: '/sales/settings', icon: Settings, permissionKey: 'settings' },
  ];

  // Chief Security Officer Navigation Menu
  const securityNav = [
    { label: 'Surveillance Wall', path: '/security', icon: Camera, permissionKey: 'security' },
    { label: 'NVR Playback', path: '/security?tab=playback', icon: Film, permissionKey: 'security' },
    { label: 'IP Cameras', path: '/security?tab=cameras', icon: Server, permissionKey: 'security' },
    { label: 'Security Alerts', path: '/security?tab=alerts', icon: Bell, permissionKey: 'security' },
    { label: 'Incident Reports', path: '/admin/reports', icon: FileText, permissionKey: 'reports' },
    { label: 'Settings', path: '/security?tab=settings', icon: Settings, permissionKey: 'settings' },
  ];

  // Dynamically filter nav items according to the active user's permissions
  const filteredAdminNav = adminNav.filter((item) => {
    if (item.permissionKey === 'security') {
      return (
        (user?.role === ROLES.SUPER_ADMIN || user?.role === ROLES.ADMIN || user?.role === ROLES.SECURITY) &&
        hasPermission(user, 'security')
      );
    }
    return hasPermission(user, item.permissionKey);
  });
  const filteredSecurityNav = securityNav.filter((item) => hasPermission(user, item.permissionKey));

  const canAccessAdmin = ADMIN_ROLES.includes(user?.role);
  const canAccessSales = SALES_ROLES.includes(user?.role);
  const canAccessSecurity = SECURITY_ROLES.includes(user?.role);

  // Available portals according to authenticated user's actual role
  const availablePortals = [];
  if (canAccessAdmin) availablePortals.push({ id: 'admin', label: 'Admin Portal', path: '/admin' });
  if (canAccessSales) availablePortals.push({ id: 'sales', label: 'Sales Portal', path: '/sales' });
  if (canAccessSecurity) availablePortals.push({ id: 'security', label: 'Security Portal', path: '/security' });

  const currentPortalId = isAdminPortal ? 'admin' : isSecurityPortal ? 'security' : 'sales';
  const otherPortals = availablePortals.filter((p) => p.id !== currentPortalId);
  const nextPortal = otherPortals[0] || null;

  // If a staff member with admin access is browsing Sales, allow quick shortcuts to admin catalog/reports
  const extraSalesItems = [];
  if (canAccessAdmin) {
    if (hasPermission(user, 'products') && !salesNav.some((i) => i.permissionKey === 'products')) {
      extraSalesItems.push({ label: 'Products Catalog', path: '/admin?tab=products', icon: Package, permissionKey: 'products' });
    }
    if (hasPermission(user, 'reports') && !salesNav.some((i) => i.permissionKey === 'reports')) {
      extraSalesItems.push({ label: 'Analytics Reports', path: '/admin?tab=reports', icon: FileText, permissionKey: 'reports' });
    }
    if (hasPermission(user, 'discounts') && !salesNav.some((i) => i.permissionKey === 'discounts')) {
      extraSalesItems.push({ label: 'Discounts & Promos', path: '/admin?tab=discounts', icon: Percent, permissionKey: 'discounts' });
    }
  }

  const filteredSalesNav = [
    ...salesNav.filter((item) => hasPermission(user, item.permissionKey)),
    ...extraSalesItems,
  ];

  let currentNav = [];
  if (isSecurityPortal) {
    currentNav = filteredSecurityNav.length > 0 ? filteredSecurityNav : securityNav;
  } else if (isAdminPortal) {
    currentNav = filteredAdminNav;
  } else {
    currentNav = filteredSalesNav;
  }

  const handleToggleRole = () => {
    if (nextPortal) {
      navigate(nextPortal.path);
    }
  };


  return (
    <div className="min-h-screen text-[#012D1D] flex font-sans" style={{ backgroundColor: CR }}>
      {/* 1. Desktop Placeholder to reserve 80px space when sidebar is collapsed */}
      <div className="hidden lg:block w-20 shrink-0" />

      {/* 2. Desktop Hover-Expanding Dark Luxury Sidebar (RoomBridge #012D1D) */}
      <aside
        onMouseEnter={() => setIsSidebarHovered(true)}
        onMouseLeave={() => setIsSidebarHovered(false)}
        className={`hidden lg:flex fixed top-0 bottom-0 left-0 z-40 flex-col justify-between text-white border-r transition-all duration-300 ease-in-out select-none shadow-2xl ${
          isSidebarHovered ? 'w-68' : 'w-20'
        }`}
        style={{ backgroundColor: DK, borderColor: 'rgba(255,255,255,0.08)' }}
      >
        {/* Top: Brand Header */}
        <div className="p-4 border-b border-white/10 flex items-center min-h-[72px]">
          <Link to="/" className="flex items-center group w-full">
            <div
              className="flex h-11 w-11 items-center justify-center rounded-xl shrink-0 shadow-md group-hover:scale-105 transition-transform"
              style={{ backgroundColor: ACC, color: DK }}
            >
              <Sparkles className="h-5 w-5" />
            </div>
            <div
              className={`overflow-hidden transition-all duration-300 ${
                isSidebarHovered ? 'opacity-100 max-w-[190px] ml-3' : 'opacity-0 max-w-0 pointer-events-none'
              }`}
            >
              <div className="font-serif text-2xl font-black tracking-tight text-white leading-none">
                GLOME
              </div>
              <div className="text-[11px] tracking-wider uppercase font-semibold mt-1 truncate" style={{ color: ACC }}>
                {isSuperAdmin
                  ? 'Super Administrator'
                  : isSecurityPortal
                  ? 'Surveillance & Security'
                  : isAdmin
                  ? 'Store Administration'
                  : ROLE_LABELS[user?.role] || 'Sales Representative'}
              </div>
            </div>
          </Link>
        </div>

        {/* Center: Scrollable Navigation Menu */}
        <div className="flex-1 overflow-y-auto px-2.5 py-4 space-y-1 scrollbar-thin scrollbar-thumb-white/10">
          {isSidebarHovered && (
            <div className="px-3 pb-2 text-[11px] font-black uppercase tracking-wider transition-opacity" style={{ color: `${ACC}cc` }}>
              Navigation Menu
            </div>
          )}
          {currentNav.map((item) => {
            const [itemPath, itemQuery] = item.path.split('?');
            const isActive = itemQuery
              ? location.pathname === itemPath && location.search === `?${itemQuery}`
              : location.pathname === itemPath && (!location.search || location.search === '?tab=dashboard');
            const Icon = item.icon;

            return (
              <Link
                key={item.label}
                to={item.path}
                title={!isSidebarHovered ? item.label : undefined}
                className={`relative flex items-center min-h-[46px] rounded-xl text-xs font-semibold transition-all duration-150 ${
                  isSidebarHovered ? 'px-3.5 justify-between' : 'px-0 justify-center'
                } ${
                  isActive
                    ? 'shadow-xs font-bold'
                    : 'text-white/70 hover:text-white hover:bg-white/8'
                }`}
                style={
                  isActive
                    ? { backgroundColor: `${ACC}22`, color: ACC }
                    : {}
                }
              >
                <div className={`flex items-center ${isSidebarHovered ? 'gap-3 min-w-0' : 'justify-center'}`}>
                  <Icon
                    className="h-5 w-5 shrink-0 transition-transform"
                    style={{ color: isActive ? ACC : 'rgba(255,255,255,0.7)' }}
                  />
                  {isSidebarHovered && (
                    <span className="truncate whitespace-nowrap">{item.label}</span>
                  )}
                </div>
                {isSidebarHovered && item.badge && (
                  <span
                    className="px-2 py-0.5 rounded-full text-xs font-bold shrink-0 shadow-2xs"
                    style={
                      isActive
                        ? { backgroundColor: ACC, color: DK }
                        : { backgroundColor: '#ef4444', color: '#ffffff' }
                    }
                  >
                    {item.badge}
                  </span>
                )}
                {!isSidebarHovered && item.badge && (
                  <span
                    className="absolute top-2 right-2.5 w-2 h-2 rounded-full"
                    style={{ backgroundColor: isActive ? ACC : '#ef4444' }}
                  />
                )}
              </Link>
            );
          })}
        </div>

        {/* Bottom User Info (View Sales button removed completely as requested) */}
        <div className="p-3 border-t border-white/10">
          <div className={`flex items-center ${isSidebarHovered ? 'gap-3 px-2 py-1.5' : 'justify-center py-2'}`}>
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center overflow-hidden shrink-0 font-bold text-xs shadow-xs"
              style={{ backgroundColor: `${ACC}25`, color: ACC }}
            >
              {user?.name ? user.name[0].toUpperCase() : (isAdmin ? 'A' : 'S')}
            </div>
            {isSidebarHovered && (
              <div className="min-w-0 flex-1">
                <p className="text-white text-xs font-semibold truncate leading-tight">
                  {user?.name || (isSuperAdmin ? 'Sohail Shabbir' : isAdmin ? 'Store Admin' : 'Ali Raza')}
                </p>
                <p className="text-[11px] truncate mt-0.5" style={{ color: `${ACC}cc` }}>
                  {ROLE_LABELS[user?.role] || (isSuperAdmin ? 'Super Administrator' : isAdmin ? 'Store Administrator' : 'Sales Representative')}
                </p>
              </div>
            )}
            {isSidebarHovered && (
              <button
                type="button"
                onClick={async () => {
                  await dispatch(logoutSession());
                  navigate('/login', { replace: true });
                }}
                title="Sign Out"
                className="p-1.5 rounded-lg text-white/60 hover:text-rose-400 hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* 3. Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        {/* Top Navbar */}
        <header
          className="sticky top-0 z-20 bg-white border-b px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between gap-4 shadow-2xs"
          style={{ borderColor: BORDER }}
        >
          {/* Mobile hamburger */}
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            aria-label="Open sidebar"
            className="lg:hidden p-2 text-gray-700 hover:bg-gray-100 rounded-xl"
          >
            <Menu className="h-5 w-5" />
          </button>

          {/* Search Bar with Ctrl+K shortcut & quick route dropdown */}
          <div className="relative flex-1 max-w-md hidden sm:block">
            <form onSubmit={handleSearchSubmit}>
              <input
                ref={searchInputRef}
                type="text"
                aria-label="Search dashboard"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchDropdownOpen(true);
                }}
                onFocus={() => setSearchDropdownOpen(true)}
                onBlur={() => setTimeout(() => setSearchDropdownOpen(false), 200)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setSearchDropdownOpen(false);
                    searchInputRef.current?.blur();
                  }
                }}
                placeholder="Search orders, customers, products... (Ctrl + K)"
                className="w-full rounded-xl border py-2 pl-9 pr-14 text-xs placeholder-gray-400 focus:bg-white focus:outline-none transition-all"
                style={{
                  backgroundColor: `${CR}`,
                  borderColor: BORDER,
                  color: DK,
                }}
              />
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
              <button
                type="button"
                onClick={() => {
                  searchInputRef.current?.focus();
                  setSearchDropdownOpen(true);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-mono px-1.5 py-0.5 rounded border text-gray-600 hover:bg-gray-50 cursor-pointer"
                style={{ backgroundColor: '#ffffff', borderColor: BORDER }}
                title="Press Ctrl+K to search"
              >
                ⌘K
              </button>
            </form>

            {/* Quick Search Results Dropdown */}
            {searchDropdownOpen && searchQuery.trim().length > 0 && (
              <div
                className="absolute left-0 right-0 top-full mt-1.5 rounded-xl border bg-white p-2 shadow-xl z-50 animate-in fade-in slide-in-from-top-2 duration-150"
                style={{ borderColor: BORDER }}
              >
                <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                  Quick Search For &ldquo;{searchQuery.trim()}&rdquo;
                </div>
                <button
                  type="button"
                  onMouseDown={() => handleSearchSubmit(null, '/admin/orders')}
                  className="w-full text-left flex items-center justify-between px-3 py-2 text-xs rounded-lg hover:bg-gray-50 text-gray-700 font-medium cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <ShoppingBag className="h-3.5 w-3.5 text-[#8E4E14]" />
                    <span>Search in <strong>Orders</strong></span>
                  </span>
                  <span className="text-[10px] text-gray-400 font-mono">/admin/orders</span>
                </button>
                <button
                  type="button"
                  onMouseDown={() => handleSearchSubmit(null, '/admin/products')}
                  className="w-full text-left flex items-center justify-between px-3 py-2 text-xs rounded-lg hover:bg-gray-50 text-gray-700 font-medium cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Package className="h-3.5 w-3.5 text-[#8E4E14]" />
                    <span>Search in <strong>Products</strong></span>
                  </span>
                  <span className="text-[10px] text-gray-400 font-mono">/admin/products</span>
                </button>
                <button
                  type="button"
                  onMouseDown={() => handleSearchSubmit(null, '/admin/customers')}
                  className="w-full text-left flex items-center justify-between px-3 py-2 text-xs rounded-lg hover:bg-gray-50 text-gray-700 font-medium cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 text-[#8E4E14]" />
                    <span>Search in <strong>Customers</strong></span>
                  </span>
                  <span className="text-[10px] text-gray-400 font-mono">/admin/customers</span>
                </button>
              </div>
            )}
          </div>

          {/* Right Header Badges & Actions */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Quick Portal Switcher (only shown if user has access to multiple portals) */}
            {availablePortals.length > 1 && nextPortal && (
              <button
                type="button"
                onClick={handleToggleRole}
                title={`Switch to ${nextPortal.label}`}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 min-h-[44px] text-xs font-bold transition-all cursor-pointer shadow-2xs hover:shadow-xs"
                style={{
                  backgroundColor: '#ffffff',
                  borderColor: BORDER,
                  color: DK,
                }}
              >
                <ArrowRightLeft className="h-4 w-4" style={{ color: BTN }} />
                <span className="hidden md:inline">
                  Switch to {nextPortal.label}
                </span>
              </button>
            )}

            {/* Date Indicator Badge */}
            <div
              className="hidden xl:flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold"
              style={{
                backgroundColor: '#ffffff',
                borderColor: BORDER,
                color: DK,
              }}
            >
              <Calendar className="h-4 w-4" style={{ color: BTN }} />
              <span>{new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date())}</span>
            </div>

            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotificationsOpen(!notificationsOpen)}
                aria-label="Notifications"
                className="relative p-2.5 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-gray-600 hover:bg-gray-100 transition-colors cursor-pointer border"
                style={{ borderColor: BORDER, backgroundColor: '#ffffff' }}
              >
                <Bell className="h-5 w-5" style={{ color: DK }} />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-xs font-bold text-white shadow-2xs">
                    {unreadCount}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {notificationsOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 10 }}
                    className="absolute right-0 mt-2 w-80 rounded-2xl bg-white shadow-xl border py-3 z-50 text-xs"
                    style={{ borderColor: BORDER }}
                  >
                    <div className="px-4 pb-2 border-b flex items-center justify-between" style={{ borderColor: BORDER }}>
                      <span className="font-bold text-xs" style={{ color: DK }}>Notifications</span>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={() => markAllRead.mutate()}
                          className="text-xs font-semibold cursor-pointer"
                          style={{ color: BTN }}
                        >
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="divide-y max-h-64 overflow-y-auto" style={{ borderColor: BORDER }}>
                      {notifications.length === 0 ? (
                        <div className="p-4 text-center text-xs text-gray-500">
                          No notifications right now.
                        </div>
                      ) : (
                        notifications.map((n) => (
                          <div key={n._id} className="p-3 hover:bg-stone-50 transition-colors cursor-pointer">
                            <div className="font-bold text-xs" style={{ color: DK }}>{n.title}</div>
                            <p className="text-gray-500 text-xs mt-0.5">{n.body}</p>
                            <span className="text-xs text-gray-400 mt-1 block">{timeAgo(n.createdAt)}</span>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Profile Avatar & Info */}
            <div className="relative">
              <button
                type="button"
                aria-label="Staff account menu"
                aria-haspopup="menu"
                aria-expanded={userMenuOpen}
                onClick={() => setUserMenuOpen(!userMenuOpen)}
                className="flex items-center gap-2.5 p-1.5 min-h-[44px] rounded-xl hover:bg-gray-100 transition-colors cursor-pointer border"
                style={{ borderColor: BORDER, backgroundColor: '#ffffff' }}
              >
                <div
                  className="h-8 w-8 rounded-full text-white flex items-center justify-center font-bold text-xs shadow-xs"
                  style={{ backgroundColor: DK }}
                >
                  {user?.name ? user.name[0] : (isAdmin ? 'S' : 'A')}
                </div>
                <div className="hidden sm:flex flex-col text-left">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-bold leading-none" style={{ color: DK }}>
                      {user?.name || (isSuperAdmin ? 'Sohail Shabbir' : 'Ali Raza')}
                    </span>
                    {isSuperAdmin && (
                      <span
                        className="text-[9px] font-extrabold px-1.5 py-0.2 rounded"
                        style={{ backgroundColor: ACC, color: DK }}
                      >
                        Super Admin
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-gray-500 font-medium capitalize mt-0.5">
                    {ROLE_LABELS[user?.role] || (isAdmin ? 'Administrator' : 'Sales Representative')}
                  </span>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-gray-400 hidden sm:block" />
              </button>

              <AnimatePresence>
                {userMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 10 }}
                    className="absolute right-0 mt-2 w-64 rounded-2xl bg-white shadow-xl border py-2 z-50 text-xs"
                    style={{ borderColor: BORDER }}
                  >
                    <div className="px-4 py-2 border-b" style={{ borderColor: BORDER }}>
                      <div className="font-bold flex items-center justify-between" style={{ color: DK }}>
                        <span>{user?.name || (isSuperAdmin ? 'Sohail Shabbir' : 'Ali Raza')}</span>
                        {isSuperAdmin && (
                          <span
                            className="text-[9px] font-bold px-1.5 py-0.2 rounded"
                            style={{ backgroundColor: ACC, color: DK }}
                          >
                            Super
                          </span>
                        )}
                      </div>
                      <div className="text-gray-400 truncate">{user?.email || 'admin@glomemall.com'}</div>
                      <div className="text-[11px] font-semibold text-emerald-700 mt-1">
                        Role: {ROLE_LABELS[user?.role] || user?.role}
                      </div>
                    </div>

                    {isImpersonating && (
                      <button
                        type="button"
                        onClick={() => {
                          dispatch(stopImpersonation());
                          setUserMenuOpen(false);
                        }}
                        className="w-full text-left px-4 py-2 hover:bg-stone-50 flex items-center gap-2 font-bold text-rose-700"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Exit Test Preview Mode</span>
                      </button>
                    )}

                    {otherPortals.map((portal) => (
                      <button
                        key={portal.id}
                        type="button"
                        onClick={() => {
                          navigate(portal.path);
                          setUserMenuOpen(false);
                        }}
                        className="w-full text-left px-4 py-2 hover:bg-stone-50 flex items-center gap-2 font-semibold cursor-pointer"
                        style={{ color: DK }}
                      >
                        <ArrowRightLeft className="h-3.5 w-3.5" style={{ color: BTN }} />
                        <span>Switch to {portal.label}</span>
                      </button>
                    ))}

                    <Link
                      to="/"
                      className="block px-4 py-2 text-gray-700 hover:bg-stone-50 font-medium"
                      onClick={() => setUserMenuOpen(false)}
                    >
                      Customer Storefront
                    </Link>

                    <div className="my-1 border-t" style={{ borderColor: BORDER }}></div>

                    <button
                      type="button"
                      onClick={async () => {
                        setUserMenuOpen(false);
                        await dispatch(logoutSession());
                        navigate('/login', { replace: true });
                      }}
                      className="w-full text-left px-4 py-2 text-rose-600 hover:bg-rose-50 flex items-center gap-2 font-semibold transition-colors cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      <span>Sign Out</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Impersonation Banner for Super Admin */}
        {isImpersonating && (
          <div
            className="px-4 sm:px-6 py-2.5 text-xs font-bold text-white flex flex-wrap items-center justify-between gap-3 shadow-xs sticky top-18 z-30"
            style={{ backgroundColor: BTN }}
          >
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 shrink-0" style={{ color: ACC }} />
              <span>
                Super Admin Test View: Previewing portal as <strong>{user?.name}</strong> ({ROLE_LABELS[user?.role] || user?.role}) with custom assigned permissions.
              </span>
            </div>
            <button
              type="button"
              onClick={() => dispatch(stopImpersonation())}
              className="rounded-xl px-3.5 py-1.5 bg-white text-gray-900 font-extrabold hover:bg-stone-100 transition-colors cursor-pointer text-xs shadow-2xs"
            >
              Exit Test View ({originalUser?.name || 'Super Admin'})
            </button>
          </div>
        )}

        {/* Dynamic Nested Page Content */}
        <main className="p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>

      {/* 4. Mobile Slide-out Drawer */}
      <AnimatePresence>
        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileSidebarOpen(false)}
              className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            />

            {/* Sidebar content (RoomBridge #012D1D) */}
            <motion.div
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: 'spring', damping: 25, stiffness: 250 }}
              className="relative w-72 text-white flex flex-col justify-between h-full shadow-2xl z-10 border-r border-white/10"
              style={{ backgroundColor: DK }}
            >
              <div className="p-5 flex items-center justify-between border-b border-white/10">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-9 w-9 items-center justify-center rounded-xl shadow-md"
                    style={{ backgroundColor: ACC, color: DK }}
                  >
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="font-serif text-xl font-black text-white leading-none">GLOME</div>
                    <div className="text-[11px] font-semibold tracking-wider uppercase mt-0.5" style={{ color: ACC }}>
                      {isSecurityPortal ? 'Chief Security' : isAdmin ? 'Store Admin' : 'Sales Rep'}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileSidebarOpen(false)}
                  aria-label="Close sidebar"
                  className="p-1.5 rounded-lg text-white/60 hover:text-white hover:bg-white/10 transition-colors"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-1">
                {currentNav.map((item) => {
                  const [itemPath, itemQuery] = item.path.split('?');
                  const isActive = itemQuery
                    ? location.pathname === itemPath && location.search === `?${itemQuery}`
                    : location.pathname === itemPath && (!location.search || location.search === '?tab=dashboard');
                  const Icon = item.icon;

                  return (
                    <Link
                      key={item.label}
                      to={item.path}
                      onClick={() => setMobileSidebarOpen(false)}
                      className={`flex items-center justify-between px-3.5 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold transition-all ${
                        isActive
                          ? 'shadow-xs font-bold'
                          : 'text-white/70 hover:bg-white/10 hover:text-white'
                      }`}
                      style={
                        isActive
                          ? { backgroundColor: `${ACC}22`, color: ACC }
                          : {}
                      }
                    >
                      <div className="flex items-center gap-3">
                        <Icon className="h-4 w-4 shrink-0" style={{ color: isActive ? ACC : 'rgba(255,255,255,0.7)' }} />
                        <span>{item.label}</span>
                      </div>
                      {item.badge && (
                        <span
                          className="px-2 py-0.5 rounded-full text-xs font-bold shadow-2xs"
                          style={
                            isActive
                              ? { backgroundColor: ACC, color: DK }
                              : { backgroundColor: '#ef4444', color: '#ffffff' }
                          }
                        >
                          {item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>

              <div className="p-4 border-t border-white/10 space-y-2">
                {availablePortals.length > 1 && nextPortal && (
                  <button
                    type="button"
                    onClick={() => {
                      handleToggleRole();
                      setMobileSidebarOpen(false);
                    }}
                    className="w-full flex items-center justify-center gap-2 rounded-xl py-2.5 min-h-[44px] text-xs font-bold transition-all shadow-sm cursor-pointer"
                    style={{ backgroundColor: BTN, color: '#ffffff' }}
                  >
                    <ArrowRightLeft className="h-4 w-4" />
                    <span>Switch to {nextPortal.label}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={async () => {
                    setMobileSidebarOpen(false);
                    await dispatch(logoutSession());
                    navigate('/login', { replace: true });
                  }}
                  className="w-full flex items-center justify-center gap-2 rounded-xl py-2.5 min-h-[44px] text-xs font-bold text-rose-400 bg-white/5 hover:bg-rose-500/20 border border-rose-500/30 transition-all cursor-pointer"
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
