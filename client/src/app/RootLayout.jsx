import { useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { Toaster } from 'sonner';
import { bootstrapSession, selectCurrentUser } from '@/features/auth/authSlice';
import { replaceItems, selectCartItems } from '@/features/cart/cartSlice';
import { get, put, post } from '@/lib/api';
import { setCurrency } from '@/lib/format';
import { ConfirmProvider } from '@/components/ui';

// Things that must happen once for the whole app, whatever page is showing.
export default function RootLayout() {
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const user = useSelector(selectCurrentUser);
  const items = useSelector(selectCartItems);
  const { pathname } = useLocation();

  // 1) Restore the session from the refresh cookie.
  useEffect(() => {
    dispatch(bootstrapSession());
  }, [dispatch]);

  // 2) Store currency and shipping rules.
  useQuery({
    queryKey: ['settings', 'public'],
    queryFn: async () => {
      const { data } = await get('/settings/public');
      setCurrency(data.currency);
      return data;
    },
    staleTime: 10 * 60 * 1000,
  });

  // 3) Jump to the top on page changes (but not when only the query string changes).
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
  }, [pathname]);

  // 4) Bag <-> server. When someone signs in, their saved bag and this device's bag are merged.
  //    After that, every change is saved (after a short pause) so the bag follows them across
  //    devices and the abandoned-bag reminder knows what was left behind.
  const syncedFor = useRef(null);
  const skipNextSave = useRef(true);

  useEffect(() => {
    if (!user) {
      syncedFor.current = null;
      skipNextSave.current = true;
      return;
    }
    if (syncedFor.current === user._id) return;
    syncedFor.current = user._id;

    const payload = items.map(({ productId, variantId, quantity }) => ({ product: productId, variantId, quantity }));
    post('/account/cart/merge', { items: payload })
      .then(({ data }) => {
        skipNextSave.current = true;
        dispatch(replaceItems(data.map(toLocalLine)));
        queryClient.invalidateQueries({ queryKey: ['wishlist'] });
      })
      .catch(() => {
        // The local bag keeps working even if the merge fails.
      });
    // `items` is read once, when the user changes; later edits are handled by the effect below.
  }, [user, dispatch, queryClient]);

  useEffect(() => {
    if (!user || syncedFor.current !== user._id) return undefined;
    if (skipNextSave.current) {
      skipNextSave.current = false;
      return undefined;
    }
    const timer = setTimeout(() => {
      const payload = items.map(({ productId, variantId, quantity }) => ({ product: productId, variantId, quantity }));
      put('/account/cart', { items: payload }).catch(() => {});
    }, 900);
    return () => clearTimeout(timer);
  }, [items, user]);

  return (
    <MotionConfig reducedMotion="user">
      <ConfirmProvider>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-full focus:bg-forest focus:px-5 focus:py-3 focus:text-sm focus:font-semibold focus:text-white"
        >
          Skip to content
        </a>
        <Outlet />
        <Toaster position="top-center" richColors closeButton toastOptions={{ style: { fontFamily: 'var(--font-sans)' } }} />
      </ConfirmProvider>
    </MotionConfig>
  );
}

// Turns a line from the server's hydrated bag into the shape the bag uses locally.
export const toLocalLine = (l) => ({
  productId: l.productId,
  variantId: l.variantId,
  slug: l.slug,
  name: l.name,
  brand: l.brand,
  image: l.image,
  size: l.size,
  color: l.color,
  colorHex: l.colorHex,
  price: l.price,
  originalPrice: l.originalPrice,
  stock: l.stock,
  quantity: l.quantity,
});
