import { createSlice } from '@reduxjs/toolkit';
import {
  DEFAULT_ROLE_PERMISSIONS,
} from '@/constants/roles';
import { requestRefresh, post } from '@/lib/api';

const initialState = {
  user: null, // Kept strictly in memory only (restored via httpOnly refresh cookie)
  impersonatedUser: null,
  accessToken: null, // Kept strictly in memory only (never saved to localStorage)
  isAuthReady: false,
  sessionError: false,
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
      state.sessionError = false;
    },
    setUser: (state, { payload }) => {
      state.user = payload;
    },
    setAuthReady: (state, { payload }) => {
      state.isAuthReady = payload ?? true;
      state.sessionError = false;
    },
    setSessionError: (state) => {
      state.isAuthReady = false;
      state.sessionError = true;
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
      state.sessionError = false;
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
  setSessionError,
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
  dispatch(setAuthReady(false));
  try {
    const result = await requestRefresh();
    const { accessToken, user } = result || {};
    if (accessToken && user) {
      dispatch({ type: 'cart/setCartUser', payload: user._id || user.id });
      dispatch(setCredentials({ accessToken, user }));
    } else {
      dispatch(setAuthReady(true));
    }
  } catch (error) {
    if (error?.response?.status === 401) dispatch(setAuthReady(true));
    else dispatch(setSessionError());
  }
};

/**
 * logoutSession — called when user signs out from storefront or dashboard.
 * Issues POST /api/v1/auth/logout to revoke server-side refresh token and clear cookie,
 * then cleans up user cart and auth credentials.
 */
export const logoutSession = () => async (dispatch) => {
  try {
    await post('/auth/logout').catch(() => {});
  } finally {
    dispatch({ type: 'cart/clearCart' });
    dispatch({ type: 'cart/setCartUser', payload: 'guest' });
    dispatch(clearCredentials());
  }
};
