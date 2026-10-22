import { createSlice } from '@reduxjs/toolkit';

const STORAGE_KEY = 'glome_bag_v2';
export const MAX_QTY = 20;

const load = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const persistCart = (items) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // Storage can be blocked (private mode). The bag still works for this visit.
  }
};

// A bag line is identified by product + variant (one size/colour of a product).
// Display fields are copied in so the bag renders instantly, even offline.
// The server re-prices everything at checkout, so these prices are never trusted.
const same = (a, b) => a.productId === b.productId && a.variantId === b.variantId;

const slice = createSlice({
  name: 'cart',
  initialState: { items: load(), justAdded: null, drawerOpen: false },
  reducers: {
    addItem: (state, { payload }) => {
      const { quantity = 1, ...line } = payload;
      const existing = state.items.find((i) => same(i, line));
      const max = Math.min(MAX_QTY, line.stock ?? MAX_QTY);
      if (existing) existing.quantity = Math.min(existing.quantity + quantity, max);
      else state.items.push({ ...line, quantity: Math.min(quantity, max) });
      state.justAdded = { name: line.name, image: line.image, size: line.size, color: line.color, at: Date.now() };
      state.drawerOpen = true;
    },
    removeItem: (state, { payload }) => {
      state.items = state.items.filter((i) => !same(i, payload));
    },
    setQuantity: (state, { payload }) => {
      const item = state.items.find((i) => same(i, payload));
      if (!item) return;
      if (payload.quantity <= 0) state.items = state.items.filter((i) => !same(i, payload));
      else item.quantity = Math.min(payload.quantity, MAX_QTY, item.stock ?? MAX_QTY);
    },
    replaceItems: (state, { payload }) => {
      state.items = payload;
    },
    clearCart: (state) => {
      state.items = [];
      state.justAdded = null;
    },
    closeDrawer: (state) => {
      state.drawerOpen = false;
    },
    openDrawer: (state) => {
      state.drawerOpen = true;
    },
  },
});

export const { addItem, removeItem, setQuantity, replaceItems, clearCart, closeDrawer, openDrawer } = slice.actions;
export default slice.reducer;

export const selectCartItems = (state) => state.cart.items;
export const selectCartCount = (state) => state.cart.items.reduce((n, i) => n + i.quantity, 0);
export const selectCartSubtotal = (state) => state.cart.items.reduce((s, i) => s + i.price * i.quantity, 0);
export const selectDrawerOpen = (state) => state.cart.drawerOpen;
export const selectJustAdded = (state) => state.cart.justAdded;
