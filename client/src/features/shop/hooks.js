import { useCallback, useEffect, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { get, post, getErrorMessage } from '@/lib/api';
import { selectCurrentUser } from '@/features/auth/authSlice';
import { addItem, toggleWishlist, selectWishlist } from '@/features/cart/cartSlice';

export const useProducts = (params, options = {}) =>
  useQuery({
    queryKey: ['products', params],
    queryFn: () => get('/products', params),
    placeholderData: keepPreviousData,
    ...options,
  });

export const useFacets = (params) =>
  useQuery({ queryKey: ['facets', params], queryFn: async () => (await get('/products/facets', params)).data, staleTime: 5 * 60 * 1000 });

export const useCategories = () =>
  useQuery({ queryKey: ['categories'], queryFn: async () => (await get('/categories')).data, staleTime: 10 * 60 * 1000 });

// ---- Bag helpers ------------------------------------------------------------------------

export const unitPrice = (product, variant) => {
  const base = variant?.priceOverride ?? product.price;
  return Math.round(base * (1 - (product.discountPercent || 0) / 100) * 100) / 100;
};

/** A bag line for one size/colour of a product. */
export const toBagLine = (product, variant, quantity = 1) => ({
  productId: product._id,
  variantId: variant._id,
  slug: product.slug,
  name: product.name,
  brand: product.brand,
  image: product.images?.[0]?.url,
  size: variant.size,
  color: variant.color.name,
  colorHex: variant.color.hex,
  price: unitPrice(product, variant),
  originalPrice: variant.priceOverride ?? product.price,
  stock: variant.stock ?? (variant.inStock ? 99 : 0),
  inStock: variant.inStock !== undefined ? variant.inStock : variant.stock > 0,
  quantity,
});

export const useAddToBag = () => {
  const dispatch = useDispatch();
  return useCallback(
    (product, variant, quantity = 1) => {
      const isAvailable = variant?.inStock !== undefined ? variant.inStock : variant?.stock > 0;
      if (!variant || !isAvailable) {
        toast.error('That option is sold out');
        return false;
      }
      dispatch(addItem(toBagLine(product, variant, quantity)));
      track({ type: 'add_to_cart', productId: product._id });
      return true;
    },
    [dispatch],
  );
};

// ---- Wishlist (saved to the account if signed in, otherwise localStorage guest cache) ---

export const useWishlist = () => {
  const user = useSelector(selectCurrentUser);
  const dispatch = useDispatch();
  const queryClient = useQueryClient();
  const guestWishlist = useSelector(selectWishlist) || [];

  // Scope optimistic updates to the current account on shared devices.
  const wishlistKey = ['wishlist', 'ids', user?._id || user?.id];
  const { data: serverIds = [] } = useQuery({
    queryKey: wishlistKey,
    queryFn: async () => (await get('/account/wishlist/ids')).data,
    enabled: Boolean(user),
  });

  const ids = user ? serverIds : guestWishlist;
  const set = useMemo(() => new Set(ids), [ids]);

  const mutation = useMutation({
    mutationFn: (productId) => post(`/account/wishlist/${productId}`),
    // Update the heart immediately; roll back if the server says no.
    onMutate: async (productId) => {
      await queryClient.cancelQueries({ queryKey: wishlistKey });
      const previous = queryClient.getQueryData(wishlistKey);
      queryClient.setQueryData(wishlistKey, (old = []) =>
        old.includes(productId) ? old.filter((i) => i !== productId) : [...old, productId],
      );
      return { previous };
    },
    onError: (err, _id, ctx) => {
      queryClient.setQueryData(wishlistKey, ctx?.previous);
      toast.error(getErrorMessage(err));
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['wishlist'] });
    },
  });

  const toggle = (productId) => {
    const id = typeof productId === 'object' && productId !== null ? productId._id || productId.id : productId;
    if (!id) return;
    if (!user) {
      dispatch(toggleWishlist(id));
      return;
    }
    mutation.mutate(id);
  };

  return {
    ids: set,
    rawIds: ids,
    has: (id) => (id ? set.has(id) : false),
    toggle,
    count: ids.length,
  };
};

// ---- Anonymous storefront analytics -----------------------------------------------------------------

const sessionId = () => {
  try {
    let id = sessionStorage.getItem('glome_sid');
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem('glome_sid', id);
    }
    return id;
  } catch {
    return `anon-${Math.random().toString(36).slice(2, 12)}`;
  }
};

// Fire and forget: the shop never waits on this and never shows an error for it.
export const track = ({ type, productId }) => {
  post('/track', { type, productId, sessionId: sessionId() }).catch(() => {});
};

export const useTrackView = (productId) => {
  useEffect(() => {
    if (productId) track({ type: 'product_view', productId });
  }, [productId]);
};
