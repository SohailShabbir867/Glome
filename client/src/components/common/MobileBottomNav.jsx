import { Link, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { Home, Store, Heart, ShoppingBag, User } from 'lucide-react';
import { openDrawer, selectCartCount } from '@/features/cart/cartSlice';
import { selectCurrentUser } from '@/features/auth/authSlice';
import { useWishlist } from '@/features/shop/hooks';

// Simple, thumb-friendly mobile navigation bar. Hidden on product detail and checkout
// so sticky purchase actions never compete with navigation chrome.
export default function MobileBottomNav() {
  const location = useLocation();
  const dispatch = useDispatch();
  const cartCount = useSelector(selectCartCount);
  const user = useSelector(selectCurrentUser);
  const { count: wishlistCount } = useWishlist();

  const hidden =
    location.pathname.startsWith('/product/') ||
    location.pathname.startsWith('/checkout');

  if (hidden) return null;

  const isShop =
    location.pathname === '/shop' ||
    location.pathname === '/shoes' ||
    location.pathname === '/men' ||
    location.pathname === '/women' ||
    location.pathname === '/accessories' ||
    location.pathname === '/sale';

  const accountHref = user ? '/account/orders' : '/login';
  const isAccount =
    location.pathname.startsWith('/account') ||
    location.pathname === '/login' ||
    location.pathname === '/register';

  const tabClass = (active) =>
    `relative flex min-h-[52px] flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors ${
      active ? 'text-[#012D1D]' : 'text-[#596b63] hover:text-[#012D1D]'
    }`;

  return (
    <nav
      aria-label="Mobile navigation"
      className="md:hidden fixed inset-x-0 bottom-0 z-40 border-t border-[#E8E2D9] bg-white/95 backdrop-blur-md pb-safe-flush shadow-[0_-2px_12px_rgba(1,45,29,0.06)]"
    >
      <div className="mx-auto flex max-w-lg items-stretch px-1">
        <Link
          to="/"
          aria-current={location.pathname === '/' ? 'page' : undefined}
          className={tabClass(location.pathname === '/')}
        >
          <Home className="size-5" aria-hidden="true" />
          <span>Home</span>
        </Link>

        <Link
          to="/shop"
          aria-current={isShop ? 'page' : undefined}
          className={tabClass(isShop)}
        >
          <Store className="size-5" aria-hidden="true" />
          <span>Shop</span>
        </Link>

        <Link
          to="/wishlist"
          aria-current={location.pathname === '/wishlist' ? 'page' : undefined}
          className={tabClass(location.pathname === '/wishlist')}
        >
          <span className="relative">
            <Heart className="size-5" aria-hidden="true" />
            {wishlistCount > 0 && (
              <span className="tabular absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#8E4E14] px-1 text-[9px] font-bold text-white">
                {wishlistCount}
              </span>
            )}
          </span>
          <span>Saved</span>
        </Link>

        <button
          type="button"
          onClick={() => dispatch(openDrawer())}
          aria-label={`Open shopping bag${cartCount ? `, ${cartCount} items` : ''}`}
          className={tabClass(location.pathname === '/cart')}
        >
          <span className="relative">
            <ShoppingBag className="size-5" aria-hidden="true" />
            {cartCount > 0 && (
              <span className="tabular absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#012D1D] px-1 text-[9px] font-bold text-white">
                {cartCount}
              </span>
            )}
          </span>
          <span>Bag</span>
        </button>

        <Link
          to={accountHref}
          aria-current={isAccount ? 'page' : undefined}
          className={tabClass(isAccount)}
        >
          <User className="size-5" aria-hidden="true" />
          <span>{user ? 'Account' : 'Sign In'}</span>
        </Link>
      </div>
    </nav>
  );
}
