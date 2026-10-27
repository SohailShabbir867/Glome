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

const initialState = loadInitialState();

export const cartSlice = createSlice({
  name: 'cart',
  initialState,
  reducers: {
    addToCart: (state, action) => {
      const { product, selectedSize, selectedColor, quantity = 1, selectedVariantId } = action.payload;
      const size = selectedSize || product.sizes?.[0] || 'Standard';
      const color = selectedColor || product.colors?.[0]?.name || product.colors?.[0] || 'Standard';

      const prodId = product._id || product.id;
      const matchedVariant = product.variants?.find(
        (v) => (v.size === size && (v.color?.name === color || v.color === color)) || v._id === selectedVariantId
      ) || product.variants?.[0];
      const variantId = selectedVariantId || matchedVariant?._id || product.variantId;

      const existingIndex = state.items.findIndex(
        (item) => (item.id === prodId || item.productId === prodId) && item.size === size && item.color === color
      );

      if (existingIndex >= 0) {
        state.items[existingIndex].quantity = Math.min(MAX_QTY, state.items[existingIndex].quantity + quantity);
        if (!state.items[existingIndex].variantId && variantId) {
          state.items[existingIndex].variantId = variantId;
        }
      } else {
        state.items.push({
          id: prodId,
          productId: prodId,
          variantId: variantId || undefined,
          name: product.name,
          price: product.price,
          image: product.image,
          size,
          color,
          brand: product.brand,
          slug: product.slug || prodId,
          quantity: Math.min(MAX_QTY, quantity),
        });
      }

      state.lastAddedItem = {
        name: product.name,
        price: product.price,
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
    // ✅ FIX: Called immediately after login/logout to scope cart data per user.
    // Pass the real userId (string) on login, or 'guest' on logout.
    setCartUser: (state, action) => {
      const newUserId = action.payload || 'guest';
      _userId = newUserId;
      // Reload cart from the new user-scoped key
      try {
        const savedCart = localStorage.getItem(cartKey());
        const savedWishlist = localStorage.getItem(wishKey());
        state.items = savedCart ? JSON.parse(savedCart) : [];
        state.wishlist = savedWishlist ? JSON.parse(savedWishlist) : [];
      } catch {
        state.items = [];
        state.wishlist = [];
      }
      state.lastAddedItem = null;
      state.isDrawerOpen = false;
    },
    // Replaces cart items wholesale — used after server-side cart merge on login.
    replaceItems: (state, action) => {
      state.items = action.payload || [];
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
