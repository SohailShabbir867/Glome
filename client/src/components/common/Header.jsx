import { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  Search,
  Heart,
  ShoppingBag,
  User,
  ChevronDown,
  Menu,
  X,
  Sparkles,
  ArrowRight,
  LogOut,
  LayoutDashboard,
  Shield,
  Package,
  Settings,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { selectCurrentUser, logoutSession } from '@/features/auth/authSlice';
import { selectCartCount, openDrawer } from '@/features/cart/cartSlice';
import { useWishlist } from '@/features/shop/hooks';
import { ROLES } from '@/constants/roles';

const NAV_ITEMS = [
  { label: 'Home', href: '/' },
  { label: 'Shop', href: '/shop' },
  { label: 'Sale', href: '/sale', isBadge: true, badgeText: 'Sale' },
  { label: 'About', href: '/about' },
  { label: 'Contact', href: '/contact' },
];

export default function Header() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isScrolled, setIsScrolled] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const user = useSelector(selectCurrentUser);
  const cartCount = useSelector(selectCartCount);
  const { count: wishlistCount } = useWishlist();

  // Track window scroll to switch button dynamically
  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 280);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close menus on route navigation
  useEffect(() => {
    setMobileMenuOpen(false);
    setUserDropdownOpen(false);
  }, [location.pathname]);

  const handleLogout = async () => {
    setUserDropdownOpen(false);
    setMobileMenuOpen(false);
    await dispatch(logoutSession());
  };

  return (
    <header className="sticky top-0 z-50 w-full bg-white/95 backdrop-blur-md border-b border-gray-100">
      {/* Main Classical Navbar */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-4 lg:gap-8">
        {/* Brand Logo - GLOME */}
        <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#0b3b2c] text-white shadow-sm group-hover:bg-[#124e3b] transition-colors">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="flex flex-col">
            <span className="font-serif text-2xl font-extrabold tracking-tight text-[#0b3b2c] leading-none">
              GLOME
            </span>
            <span className="text-[9px] uppercase tracking-[0.22em] text-[#708077] font-semibold mt-0.5">
              Online Mall
            </span>
          </div>
        </Link>

        {/* Desktop Navigation Links */}
        <nav className="hidden lg:flex items-center gap-6 xl:gap-8 shrink-0">
          {NAV_ITEMS.map((item) => {
            const isActive = location.pathname === item.href;
            return (
              <Link
                key={item.label}
                to={item.href}
                className={`whitespace-nowrap text-sm font-medium transition-colors py-2 flex items-center gap-1.5 ${
                  isActive ? 'text-[#0b3b2c] font-semibold' : 'text-[#14211d] hover:text-[#0b3b2c]'
                }`}
              >
                <span>{item.label}</span>
                {item.isBadge && (
                  <span className="px-1.5 py-0.2 rounded-full bg-[#cf7a3a] text-[9px] font-extrabold text-white uppercase tracking-wider shadow-2xs">
                    {item.badgeText || 'Sale'}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        {/* Right Section: Search Bar, Wishlist, Cart & Dynamic Auth CTA */}
        <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
          {/* Search Box */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (searchQuery.trim()) {
                navigate(`/shop?search=${encodeURIComponent(searchQuery.trim())}`);
              }
            }}
            className="relative hidden md:block w-44 lg:w-52 xl:w-60"
          >
            <input
              type="text"
              aria-label="Search products"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products..."
              className="w-full rounded-full border border-gray-200 bg-[#f8f9fa] py-2 pl-3.5 pr-8 text-xs text-[#14211d] placeholder-gray-400 focus:border-[#0b3b2c] focus:bg-white focus:outline-none transition-all"
            />
            <button
              type="submit"
              aria-label="Submit search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-[#0b3b2c] transition-colors"
            >
              <Search className="h-3.5 w-3.5" />
            </button>
          </form>

          {/* Wishlist Icon */}
          <Link
            to="/wishlist"
            aria-label="Wishlist"
            className="relative p-2 text-[#14211d] hover:text-[#0b3b2c] hover:bg-gray-100 rounded-full transition-colors hidden sm:flex"
          >
            <Heart className="h-5 w-5" />
            {wishlistCount > 0 && (
              <span className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#cf7a3a] px-1 text-[9px] font-bold text-white shadow-xs">
                {wishlistCount}
              </span>
            )}
          </Link>

          {/* Cart Icon with badge - opens Cart Drawer */}
          <button
            type="button"
            onClick={() => dispatch(openDrawer())}
            aria-label="Shopping bag"
            className="relative p-2 text-[#14211d] hover:text-[#0b3b2c] hover:bg-gray-100 rounded-full transition-colors cursor-pointer"
          >
            <ShoppingBag className="h-5 w-5" />
            {cartCount > 0 && (
              <motion.span
                key={cartCount}
                initial={{ scale: 0.6 }}
                animate={{ scale: 1 }}
                className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#0b3b2c] px-1 text-[9px] font-bold text-white shadow-xs"
              >
                {cartCount}
              </motion.span>
            )}
          </button>

          {/* User Auth CTA Logic:
              - If user is logged in -> Profile Avatar & dropdown
              - If NOT logged in:
                - At top of page -> Show "Sign In" button
                - When scrolled down -> Show "Get Started" / "Shop Now" button */}
          {user ? (
            <div className="relative">
              <button
                type="button"
                aria-label="User account menu"
                aria-haspopup="menu"
                aria-expanded={userDropdownOpen}
                onClick={() => setUserDropdownOpen(!userDropdownOpen)}
                className="flex items-center gap-2 p-1.5 rounded-full hover:bg-gray-100 transition-colors"
              >
                <div className="h-8 w-8 rounded-full bg-[#0b3b2c] text-white flex items-center justify-center text-xs font-bold uppercase">
                  {user.name ? user.name[0] : 'U'}
                </div>
                <span className="hidden sm:inline text-xs font-semibold text-[#14211d]">
                  {user.name?.split(' ')[0]}
                </span>
                <ChevronDown className="h-3.5 w-3.5 text-gray-500 hidden sm:inline" />
              </button>

              <AnimatePresence>
                {userDropdownOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 10, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 10, scale: 0.96 }}
                    transition={{ duration: 0.15 }}
                    className="absolute right-0 mt-2 w-64 rounded-2xl bg-white shadow-2xl border border-gray-100 py-2.5 z-50 text-xs"
                  >
                    <div className="px-4 py-2 border-b border-gray-100/80 mb-1">
                      <div className="font-semibold text-gray-900 truncate text-sm">{user.name}</div>
                      <div className="text-gray-400 truncate text-[11px]">{user.email}</div>
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                          user.role === ROLES.SUPER_ADMIN
                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                            : user.role === ROLES.ADMIN
                            ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                            : user.role === ROLES.SECURITY
                            ? 'bg-blue-100 text-blue-900 border border-blue-300'
                            : user.role === ROLES.SALES
                            ? 'bg-purple-100 text-purple-900 border border-purple-300'
                            : 'bg-gray-100 text-gray-700'
                        }`}>
                          {user.role === ROLES.SUPER_ADMIN ? 'Super Admin' : user.role || 'Member'}
                        </span>
                      </div>
                    </div>

                    {/* Elevated Staff / Admin Portals */}
                    {(user.role === ROLES.SUPER_ADMIN || user.role === ROLES.ADMIN) && (
                      <div className="py-1">
                        <Link
                          to="/admin"
                          onClick={() => setUserDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-gray-700 hover:bg-gray-50 hover:text-[#0b3b2c] font-medium transition-colors"
                        >
                          <LayoutDashboard className="h-4 w-4 text-[#0b3b2c]" />
                          <span>Admin Overview</span>
                        </Link>
                        <Link
                          to="/security"
                          onClick={() => setUserDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-gray-700 hover:bg-gray-50 hover:text-[#0b3b2c] font-medium transition-colors"
                        >
                          <Shield className="h-4 w-4 text-blue-600" />
                          <span>CCTV Security Matrix</span>
                        </Link>
                      </div>
                    )}

                    {user.role === ROLES.SECURITY && (
                      <div className="py-1">
                        <Link
                          to="/security"
                          onClick={() => setUserDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-gray-700 hover:bg-gray-50 hover:text-[#0b3b2c] font-medium transition-colors"
                        >
                          <Shield className="h-4 w-4 text-blue-600" />
                          <span>Security Surveillance</span>
                        </Link>
                      </div>
                    )}

                    {user.role === ROLES.SALES && (
                      <div className="py-1">
                        <Link
                          to="/sales"
                          onClick={() => setUserDropdownOpen(false)}
                          className="flex items-center gap-2.5 px-4 py-2 text-gray-700 hover:bg-gray-50 hover:text-[#0b3b2c] font-medium transition-colors"
                        >
                          <LayoutDashboard className="h-4 w-4 text-purple-600" />
                          <span>Sales Portal</span>
                        </Link>
                      </div>
                    )}

                    {/* Customer Account & Order Tracking */}
                    <div className="my-1 border-t border-gray-100"></div>
                    <Link
                      to="/account/orders"
                      onClick={() => setUserDropdownOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-gray-700 hover:bg-gray-50 hover:text-[#0b3b2c] font-medium transition-colors"
                    >
                      <Package className="h-4 w-4 text-gray-500" />
                      <span>My Orders & History</span>
                    </Link>
                    <Link
                      to="/account/profile"
                      onClick={() => setUserDropdownOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-gray-700 hover:bg-gray-50 hover:text-[#0b3b2c] font-medium transition-colors"
                    >
                      <Settings className="h-4 w-4 text-gray-500" />
                      <span>Account & Security</span>
                    </Link>
                    <Link
                      to="/wishlist"
                      onClick={() => setUserDropdownOpen(false)}
                      className="flex items-center gap-2.5 px-4 py-2 text-gray-700 hover:bg-gray-50 hover:text-[#0b3b2c] font-medium transition-colors"
                    >
                      <Heart className="h-4 w-4 text-gray-500" />
                      <span>Saved Wishlist ({wishlistCount})</span>
                    </Link>

                    <div className="my-1 border-t border-gray-100"></div>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full text-left px-4 py-2.5 text-rose-600 hover:bg-rose-50 flex items-center gap-2.5 transition-colors font-semibold"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>Sign Out</span>
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <AnimatePresence mode="wait">
                {isScrolled ? (
                  <motion.div
                    key="get-started-cta"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.2 }}
                  >
                    <Link
                      to="/shop"
                      className="inline-flex items-center gap-1.5 rounded-full bg-[#0b3b2c] hover:bg-[#124e3b] px-4.5 py-2 text-xs font-semibold text-white shadow-sm transition-all hover:scale-103 active:scale-97"
                    >
                      <span>Get Started</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </motion.div>
                ) : (
                  <motion.div
                    key="login-cta"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    transition={{ duration: 0.2 }}
                  >
                    <Link
                      to="/login"
                      className="inline-flex items-center gap-1 rounded-full border border-[#0b3b2c] text-[#0b3b2c] hover:bg-[#0b3b2c] hover:text-white px-4 py-1.5 sm:px-4.5 sm:py-2 text-xs font-semibold transition-all hover:shadow-xs active:scale-97"
                    >
                      <User className="h-3.5 w-3.5" />
                      <span>Sign In</span>
                    </Link>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          {/* Mobile hamburger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Open menu"
            className="lg:hidden p-2 text-[#14211d] hover:bg-gray-100 rounded-lg transition-colors ml-1"
          >
            {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="lg:hidden border-t border-gray-100 bg-white px-5 py-5 space-y-4"
          >
            {/* Search */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (searchQuery.trim()) {
                  navigate(`/shop?search=${encodeURIComponent(searchQuery.trim())}`);
                  setMobileMenuOpen(false);
                }
              }}
              className="relative"
            >
              <input
                type="text"
                aria-label="Search products"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search products..."
                className="w-full rounded-full border border-gray-200 bg-[#f8f9fa] py-2 pl-4 pr-10 text-xs text-[#14211d] focus:border-[#0b3b2c] focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Submit mobile search"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-[#0b3b2c]"
              >
                <Search className="h-3.5 w-3.5" />
              </button>
            </form>

            {/* Links */}
            <nav className="flex flex-col space-y-1 pt-1">
              {NAV_ITEMS.map((item) => (
                <Link
                  key={item.label}
                  to={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center justify-between text-sm font-medium py-2 px-3 rounded-lg text-[#14211d] hover:bg-gray-50 hover:text-[#0b3b2c]"
                >
                  <span>{item.label}</span>
                  {item.isBadge && (
                    <span className="px-2 py-0.5 rounded-full bg-[#cf7a3a] text-[10px] font-extrabold text-white uppercase tracking-wider">
                      {item.badgeText || 'SALE'}
                    </span>
                  )}
                </Link>
              ))}
            </nav>

            {/* User Profile / Auth and Bag in Mobile Drawer */}
            <div className="pt-3 border-t border-gray-100 space-y-3">
              {user ? (
                <div className="rounded-xl bg-gray-50/80 p-3 border border-gray-100">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <div className="h-7 w-7 rounded-full bg-[#0b3b2c] text-white flex items-center justify-center text-xs font-bold uppercase">
                        {user.name ? user.name[0] : 'U'}
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-gray-900 text-xs truncate">{user.name}</div>
                        <div className="text-[10px] text-gray-400 truncate">{user.email}</div>
                      </div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-emerald-100 text-emerald-900">
                      {user.role === ROLES.SUPER_ADMIN ? 'Super Admin' : user.role || 'Member'}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5 pt-2 border-t border-gray-200/50 text-[11px] font-medium">
                    {(user.role === ROLES.SUPER_ADMIN || user.role === ROLES.ADMIN) && (
                      <>
                        <Link
                          to="/admin"
                          onClick={() => setMobileMenuOpen(false)}
                          className="flex items-center gap-1.5 p-1.5 rounded-lg bg-white border border-gray-200/60 text-[#0b3b2c] font-semibold"
                        >
                          <LayoutDashboard className="h-3.5 w-3.5" />
                          <span>Admin</span>
                        </Link>
                        <Link
                          to="/security"
                          onClick={() => setMobileMenuOpen(false)}
                          className="flex items-center gap-1.5 p-1.5 rounded-lg bg-white border border-gray-200/60 text-blue-600 font-semibold"
                        >
                          <Shield className="h-3.5 w-3.5" />
                          <span>CCTV Matrix</span>
                        </Link>
                      </>
                    )}
                    {user.role === ROLES.SECURITY && (
                      <Link
                        to="/security"
                        onClick={() => setMobileMenuOpen(false)}
                        className="col-span-2 flex items-center gap-1.5 p-1.5 rounded-lg bg-white border border-gray-200/60 text-blue-600 font-semibold"
                      >
                        <Shield className="h-3.5 w-3.5" />
                        <span>Security Command Center</span>
                      </Link>
                    )}
                    {user.role === ROLES.SALES && (
                      <Link
                        to="/sales"
                        onClick={() => setMobileMenuOpen(false)}
                        className="col-span-2 flex items-center gap-1.5 p-1.5 rounded-lg bg-white border border-gray-200/60 text-purple-600 font-semibold"
                      >
                        <LayoutDashboard className="h-3.5 w-3.5" />
                        <span>Sales Portal</span>
                      </Link>
                    )}
                    <Link
                      to="/account/orders"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-1.5 p-1.5 rounded-lg bg-white border border-gray-200/60 text-gray-700 hover:text-[#0b3b2c]"
                    >
                      <Package className="h-3.5 w-3.5 text-gray-400" />
                      <span>My Orders</span>
                    </Link>
                    <Link
                      to="/account/profile"
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex items-center gap-1.5 p-1.5 rounded-lg bg-white border border-gray-200/60 text-gray-700 hover:text-[#0b3b2c]"
                    >
                      <Settings className="h-3.5 w-3.5 text-gray-400" />
                      <span>Account</span>
                    </Link>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      handleLogout();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full mt-2.5 pt-2 border-t border-gray-200/50 text-left text-[11px] font-semibold text-rose-600 flex items-center gap-1.5"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex-1 text-center rounded-xl bg-gray-100 py-2.5 text-xs font-semibold text-gray-800 hover:bg-gray-200 transition-colors"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex-1 text-center rounded-xl bg-[#0b3b2c] py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#124e3b] transition-colors"
                  >
                    Create Account
                  </Link>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <Link
                  to="/cart"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#0b3b2c] hover:bg-gray-50 px-2.5 py-1.5 rounded-lg"
                >
                  <ShoppingBag className="h-4 w-4" />
                  <span>Bag ({cartCount})</span>
                </Link>
                <Link
                  to="/wishlist"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-1.5 text-xs font-medium text-gray-600 hover:text-[#0b3b2c] px-2.5 py-1.5 rounded-lg"
                >
                  <Heart className="h-4 w-4" />
                  <span>Saved ({wishlistCount})</span>
                </Link>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
