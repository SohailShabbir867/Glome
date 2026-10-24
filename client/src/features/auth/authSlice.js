import { createSlice } from '@reduxjs/toolkit';
import {
  DEFAULT_ROLE_PERMISSIONS,
} from '@/constants/roles';

const loadInitialUser = () => {
  try {
    const saved = localStorage.getItem('glome_user');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (!parsed.permissions || parsed.permissions.length === 0) {
        parsed.permissions = DEFAULT_ROLE_PERMISSIONS[parsed.role] || [];
      }
      return parsed;
    }
  } catch {
    // ignore
  }
  return null;
};

const initialState = {
  user: loadInitialUser(),
  impersonatedUser: null,
  accessToken: null, // Kept strictly in memory only (never saved to localStorage)
  isAuthReady: false,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials: (state, { payload }) => {
      const userObj = payload?.user ? { ...payload.user } : null;
      if (userObj && (!userObj.permissions || userObj.permissions.length === 0)) {
        userObj.permissions = DEFAULT_ROLE_PERMISSIONS[userObj.role] || [];
      }
      state.user = userObj;
      state.impersonatedUser = null;
      state.accessToken = payload?.accessToken || null;
      state.isAuthReady = true;
      try {
        if (userObj) {
          localStorage.setItem('glome_user', JSON.stringify(userObj));
        } else {
          localStorage.removeItem('glome_user');
        }
      } catch {
        // ignore
      }
    },
    setUser: (state, { payload }) => {
      state.user = payload;
      try {
        if (payload) {
          localStorage.setItem('glome_user', JSON.stringify(payload));
        } else {
          localStorage.removeItem('glome_user');
        }
      } catch {
        // ignore
      }
    },
    setAuthReady: (state, { payload }) => {
      state.isAuthReady = payload ?? true;
    },
    impersonateStaff: (state, { payload }) => {
      state.impersonatedUser = {
        ...payload,
        permissions: payload.permissions || DEFAULT_ROLE_PERMISSIONS[payload.role] || [],
      };
    },
    stopImpersonation: (state) => {
      state.impersonatedUser = null;
    },
    clearCredentials: (state) => {
      state.user = null;
      state.impersonatedUser = null;
      state.accessToken = null;
      state.isAuthReady = true;
      try {
        localStorage.removeItem('glome_user');
        localStorage.removeItem('glome_access_token');
        localStorage.removeItem('glome_cart');
        localStorage.removeItem('glome_wishlist');
      } catch {
        // ignore
      }
    },
  },
});

export const {
  setCredentials,
  setUser,
  setAuthReady,
  impersonateStaff,
  stopImpersonation,
  clearCredentials,
} = authSlice.actions;

export const setSession = setCredentials;

export default authSlice.reducer;

// Selectors
export const selectCurrentUser = (state) => state.auth.impersonatedUser || state.auth.user;
export const selectOriginalUser = (state) => state.auth.user;
export const selectIsImpersonating = (state) => Boolean(state.auth.impersonatedUser);
export const selectAccessToken = (state) => state.auth.accessToken;
export const selectIsAuthReady = (state) => state.auth.isAuthReady;

/**
 * bootstrapSession — called once on app mount from RootLayout.
 * Restores user session and access token into memory via httpOnly refresh cookie.
 */
export const bootstrapSession = () => async (dispatch) => {
  try {
    const { requestRefresh } = await import('@/lib/api');
    const result = await requestRefresh();
    const { accessToken, user } = result || {};
    if (accessToken && user) {
      dispatch(setCredentials({ accessToken, user }));
      dispatch({ type: 'cart/setCartUser', payload: user._id || user.id });
    } else {
      dispatch(setAuthReady(true));
    }
  } catch {
    // Visitor remains a guest
    dispatch(setAuthReady(true));
  }
};
