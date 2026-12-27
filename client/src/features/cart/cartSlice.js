import { galleryFor, selectedPrice } from '../shop/utils/storeProduct.js';
import { createSlice } from '@reduxjs/toolkit';

export const MAX_QTY = 10;

// Module-level user ID used to scope localStorage keys per-user.
// Updated via setCartUser when auth changes.
let _userId = 'guest';

const cartKey = () => `glome_cart_${_userId}`;
const wishKey = () => `glome_wishlist_${_userId}`;

// Load initial cart and wishlist from localStorage.
// Keys are scoped to guest by default; setCartUser updates them after login.
const loadInitialState = () => {
  try {
    const savedCart = localStorage.getItem(cartKey());
    const savedWishlist = localStorage.getItem(wishKey());
    return {
      items: savedCart ? JSON.parse(savedCart) : [],
      wishlist: savedWishlist ? JSON.parse(savedWishlist) : [],
      lastAddedItem: null,
      isDrawerOpen: false,
    };
  } catch {
    return {
      items: [],
      wishlist: [],
      lastAddedItem: null,
      isDrawerOpen: false,
    };
  }
};

// Only lines originating in a guest session should ever go through the additive merge endpoint.
const initialState = { ...loadInitialState(), pendingGuest: [], owner: 'guest' };

export const cartSlice = createSlice({
  name: 'cart',
  initialState,
  reducers: {
    addToCart: (state, action) => {
      const { product, selectedSize, selectedColor, quantity = 1, selectedVariantId } = action.payload;
      const size = selectedSize || product.sizes?.[0] || 'Standard';
      const color = selectedColor || product.colors?.[0]?.name || product.colors?.[0] || 'Standard';

      const prodId = product._id || product.id;
      // Refuse stale or sold-out options instead of substituting the first SKU.
      const matchedVariant = product.variants?.find((v) =>
        (!selectedVariantId || v._id === selectedVariantId) &&
        v.size === size && (v.color?.name || v.color) === color &&
        (v.inStock ?? (v.stock > 0))
      );
      if (!matchedVariant?._id) return;
      const variantId = matchedVariant._id;
      // Always derive the displayed amount from the selected option, including overrides.
      const price = selectedPrice(product, matchedVariant);
      // Persist the matching swatch even when the shopper adds from the saved list.
      const image = galleryFor(product, color, true)[0] || product.image;

      const existingIndex = state.items.findIndex(
        (item) => item.productId === prodId && item.variantId === variantId
      );

      if (existingIndex >= 0) {
        state.items[existingIndex].quantity = Math.min(MAX_QTY, state.items[existingIndex].quantity + quantity);
        state.items[existingIndex].price = price;
        state.items[existingIndex].image = image;
      } else {
        state.items.push({
          id: prodId,
          productId: prodId,
          variantId: variantId || undefined,
          name: product.name,
          price,
          image,
          size,
          color,
          brand: product.brand,
          slug: product.slug || prodId,
          quantity: Math.min(MAX_QTY, quantity),
        });
      }

      state.lastAddedItem = {
        name: product.name,
        price,
        size,
        color,
        timestamp: Date.now(),
      };
      state.isDrawerOpen = true;

      try {
        localStorage.setItem(cartKey(), JSON.stringify(state.items));
      } catch {
        // Ignore storage write issues
      }
    },
    removeFromCart: (state, action) => {
      const { id, size, color } = action.payload;
      state.items = state.items.filter(
        (item) => !(item.id === id && item.size === size && item.color === color)
      );
      try {
        localStorage.setItem(cartKey(), JSON.stringify(state.items));
      } catch {
        // Ignore
      }
    },
    updateQuantity: (state, action) => {
      const { id, size, color, quantity } = action.payload;
      const item = state.items.find(
        (i) => i.id === id && i.size === size && i.color === color
      );
      if (item) {
        if (quantity <= 0) {
          state.items = state.items.filter(
            (i) => !(i.id === id && i.size === size && i.color === color)
          );
        } else {
          item.quantity = Math.min(MAX_QTY, quantity);
        }
      }
      try {
        localStorage.setItem(cartKey(), JSON.stringify(state.items));
      } catch {
        // Ignore
      }
    },
    toggleWishlist: (state, action) => {
      const payload = action.payload;
      const targetId =
        typeof payload === 'object' && payload !== null
          ? payload._id || payload.id
          : payload;
      if (!targetId) return;
      const existsIndex = state.wishlist.findIndex((id) => id === targetId);
      if (existsIndex >= 0) {
        state.wishlist.splice(existsIndex, 1);
      } else {
        state.wishlist.push(targetId);
      }
      try {
        localStorage.setItem(wishKey(), JSON.stringify(state.wishlist));
      } catch {
        // Ignore
      }
    },
    addItem: (state, action) => {
      const line = action.payload;
      const id = line.productId || line.id;
      const size = line.size || 'Standard';
      const color = line.color || 'Standard';
      const quantity = line.quantity || 1;

      const existingIndex = state.items.findIndex(
        (item) => (item.productId === id || item.id === id) && item.size === size && item.color === color
      );

      if (existingIndex >= 0) {
        state.items[existingIndex].quantity = Math.min(MAX_QTY, state.items[existingIndex].quantity + quantity);
      } else {
        state.items.push({
          id,
          productId: id,
          variantId: line.variantId,
          slug: line.slug,
          name: line.name,
          price: line.price,
          image: line.image,
          size,
          color,
          brand: line.brand,
          quantity: Math.min(MAX_QTY, quantity),
        });
      }

      state.lastAddedItem = {
        name: line.name,
        price: line.price,
        size,
        color,
        timestamp: Date.now(),
      };
      state.isDrawerOpen = true;

      try {
        localStorage.setItem(cartKey(), JSON.stringify(state.items));
      } catch {
        // Ignore
      }
    },
    removeItem: (state, action) => {
      const payload = action.payload || {};
      const id = payload.productId || payload.id;
      const variantId = payload.variantId;
      const size = payload.size;
      const color = payload.color;
      state.items = state.items.filter((item) => {
        if (variantId && item.variantId) {
          return item.variantId !== variantId;
        }
        if (id && (item.id === id || item.productId === id)) {
          if (size && color) {
            return !(item.size === size && item.color === color);
          }
          return false;
        }
        return true;
      });
      try {
        localStorage.setItem(cartKey(), JSON.stringify(state.items));
      } catch {
        // Ignore
      }
    },
    setQuantity: (state, action) => {
      const payload = action.payload || {};
      const quantity = payload.quantity;
      const id = payload.productId || payload.id;
      const variantId = payload.variantId;
      const size = payload.size;
      const color = payload.color;
      const item = state.items.find((i) => {
        if (variantId && i.variantId) return i.variantId === variantId;
        if (id && (i.id === id || i.productId === id)) {
          if (size && color) return i.size === size && i.color === color;
          return true;
        }
        return false;
      });
      if (item) {
        if (quantity <= 0) {
          state.items = state.items.filter((i) => i !== item);
        } else {
          item.quantity = Math.min(MAX_QTY, quantity);
        }
      }
      try {
        localStorage.setItem(cartKey(), JSON.stringify(state.items));
      } catch {
        // Ignore
      }
    },
    openDrawer: (state) => {
      state.isDrawerOpen = true;
    },
    closeDrawer: (state) => {
      state.isDrawerOpen = false;
    },
    toggleDrawer: (state) => {
      state.isDrawerOpen = !state.isDrawerOpen;
    },
    clearLastAdded: (state) => {
      state.lastAddedItem = null;
    },
    clearCart: (state) => {
      state.items = [];
      state.lastAddedItem = null;
      try {
        localStorage.removeItem(cartKey());
      } catch {
        // Ignore
      }
    },
    // Keep the guest snapshot until the API confirms the merge. Repeated refreshes are idempotent.
    setCartUser: (state, action) => {
      const next = action.payload || 'guest';
      if (state.owner === next) return;
      state.pendingGuest = state.owner === 'guest' ? state.items : [];
      state.owner = next;
      _userId = next;
      const saved = loadInitialState();
      state.items = state.pendingGuest.length ? state.pendingGuest : saved.items;
      state.wishlist = saved.wishlist;
      state.lastAddedItem = null;
      state.isDrawerOpen = false;
    },
    // Ignore responses for a previous account. Never erase guest edits made in another tab.
    replaceItems: (state, action) => {
      const { owner, items } = action.payload;
      if (state.owner !== owner) return;
      state.items = items;
      if (state.pendingGuest.length) {
        try {
          if (localStorage.getItem('glome_cart_guest') === JSON.stringify(state.pendingGuest)) {
            localStorage.removeItem('glome_cart_guest');
          }
        } catch {
          // Storage can be disabled in private browsing.
        }
        state.pendingGuest = [];
      }
      try {
        localStorage.setItem(cartKey(), JSON.stringify(state.items));
      } catch {
        // Ignore
      }
    },
  },
});

export const {
  addToCart,
  addItem,
  removeItem,
  setQuantity,
  openDrawer,
  closeDrawer,
  toggleDrawer,
  removeFromCart,
  updateQuantity,
  toggleWishlist,
  clearLastAdded,
  clearCart,
  setCartUser,
  replaceItems,
} = cartSlice.actions;

export const selectCartItems = (state) => state.cart?.items || [];
export const selectCartCount = (state) =>
  state.cart?.items?.reduce((total, item) => total + item.quantity, 0) || 0;
export const selectCartSubtotal = (state) =>
  state.cart?.items?.reduce((total, item) => total + item.price * item.quantity, 0) || 0;
export const selectWishlist = (state) => state.cart?.wishlist || [];
export const selectIsWishlisted = (id) => (state) =>
  state.cart?.wishlist?.includes(id) || false;
export const selectLastAddedItem = (state) => state.cart?.lastAddedItem;
export const selectDrawerOpen = (state) => state.cart?.isDrawerOpen || false;

export default cartSlice.reducer;
