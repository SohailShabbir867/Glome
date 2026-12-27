import { useEffect, useRef } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MotionConfig } from 'framer-motion';
import { Toaster, toast } from 'sonner';
import { bootstrapSession, selectOriginalUser } from '@/features/auth/authSlice';
import { replaceItems, selectCartItems } from '@/features/cart/cartSlice';
import { get, put, post } from '@/lib/api';
import { setCurrency } from '@/lib/format';
import { reconcileBag } from '@/features/cart/reconcileBag';
import { ConfirmProvider } from '@/components/ui';

// Things that must happen once for the whole app, whatever page is showing.
export default function RootLayout() {
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const user = useSelector(selectOriginalUser);
  const items = useSelector(selectCartItems);
  const store = useStore();
  const userId = user?._id || user?.id;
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

  // Restore a saved bag with GET. Only a guest-to-account transition can add quantities.
  const sync = useRef(null);
  useEffect(() => {
    if (!userId) {
      sync.current = null;
      return;
    }
    if (sync.current?.owner === userId) return;
    const session = { owner: userId, ready: false, previous: null };
    sync.current = session;
    const { pendingGuest, items: before } = store.getState().cart;
    const request = pendingGuest.length
      ? post('/account/cart/merge', { items: toPayload(pendingGuest) })
      : get('/account/cart');
    request.then(({ data }) => {
      const cart = store.getState().cart;
      if (session !== sync.current || cart.owner !== userId) return;
      const saved = data.map(toLocalLine);
      session.ready = true;
      session.previous = saved;
      // Preserve changes made while the request was in flight without overwriting other devices' lines.
      const next = cart.items === before ? saved : reconcileBag(saved, before, cart.items);
      dispatch(replaceItems({ owner: userId, items: next }));
      queryClient.invalidateQueries({ queryKey: ['wishlist'] });
    }).catch(() => {
      if (session === sync.current) toast.error('Your bag could not sync. Reload to try again.');
    });
  }, [userId, dispatch, queryClient, store]);

  useEffect(() => {
    const session = sync.current;
    if (!session?.ready || session.owner !== userId || session.previous === items) return;
    const timer = setTimeout(() => {
      if (session !== sync.current || store.getState().cart.owner !== userId) return;
      session.previous = items;
      put('/account/cart', { items: toPayload(items) }).catch(() => {
        if (session === sync.current) toast.error('Changes to your bag could not be saved.');
      });
    }, 900);
    return () => clearTimeout(timer);
  }, [items, userId, store]);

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

const toPayload = (items) => items.map(({ productId, variantId, quantity }) => ({ product: productId, variantId, quantity }));

// Turns a line from the server's hydrated bag into the shape the bag uses locally.
export const toLocalLine = (l) => ({
  id: l.productId,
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
