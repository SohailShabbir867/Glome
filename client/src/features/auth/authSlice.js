import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { api, refreshSession } from '@/lib/api';

// Auth state lives in memory only. The access token is never written to localStorage
// (so a script injected into the page cannot steal it). On every page load the app asks
// the server for a fresh token using the httpOnly refresh cookie.
const initialState = {
  user: null,
  accessToken: null,
  status: 'loading', // 'loading' until the first session check finishes, then 'ready'
};

export const bootstrapSession = createAsyncThunk('auth/bootstrap', async () => {
  try {
    await refreshSession(); // fills the store through attachAuth
  } catch {
    // Not signed in. That is a normal state, not an error.
  }
});

export const loginThunk = createAsyncThunk('auth/login', async (credentials) => {
  const { data } = await api.post('/auth/login', credentials);
  return data.data;
});

export const registerThunk = createAsyncThunk('auth/register', async (payload) => {
  const { data } = await api.post('/auth/register', payload);
  return data.data;
});

export const logoutThunk = createAsyncThunk('auth/logout', async () => {
  try {
    await api.post('/auth/logout');
  } catch {
    // Even if the server cannot be reached, the user is signed out on this device.
  }
});

const slice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setSession: (state, { payload }) => {
      state.accessToken = payload.accessToken;
      state.user = payload.user ?? state.user;
      state.status = 'ready';
    },
    setUser: (state, { payload }) => {
      state.user = payload;
    },
    sessionLost: (state) => {
      state.user = null;
      state.accessToken = null;
      state.status = 'ready';
    },
  },
  extraReducers: (builder) => {
    const signedIn = (state, { payload }) => {
      state.user = payload.user;
      state.accessToken = payload.accessToken;
      state.status = 'ready';
    };
    builder
      .addCase(bootstrapSession.fulfilled, (state) => {
        state.status = 'ready';
      })
      .addCase(loginThunk.fulfilled, signedIn)
      .addCase(registerThunk.fulfilled, signedIn)
      .addCase(logoutThunk.fulfilled, (state) => {
        state.user = null;
        state.accessToken = null;
      });
  },
});

export const { setSession, setUser, sessionLost } = slice.actions;
export default slice.reducer;

export const selectCurrentUser = (state) => state.auth.user;
export const selectAccessToken = (state) => state.auth.accessToken;
export const selectIsAuthReady = (state) => state.auth.status === 'ready';
