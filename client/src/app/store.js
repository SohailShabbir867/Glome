import { configureStore } from '@reduxjs/toolkit';
import authReducer, { selectAccessToken, sessionLost, setSession } from '@/features/auth/authSlice';
import cartReducer, { persistCart } from '@/features/cart/cartSlice';
import { attachAuth } from '@/lib/api';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    cart: cartReducer,
  },
});

// Let the API client read the token and report a lost session without importing the store itself.
attachAuth({
  read: () => selectAccessToken(store.getState()),
  write: (accessToken, user) => store.dispatch(setSession({ accessToken, user })),
  lost: () => store.dispatch(sessionLost()),
});

// Keep the bag in localStorage so it survives reloads and closed tabs.
let lastItems = store.getState().cart.items;
store.subscribe(() => {
  const items = store.getState().cart.items;
  if (items !== lastItems) {
    lastItems = items;
    persistCart(items);
  }
});
