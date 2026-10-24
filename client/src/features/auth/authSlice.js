import { createSlice } from '@reduxjs/toolkit';
import {
  ROLES,
  ROLE_LABELS,
  DEFAULT_ROLE_PERMISSIONS,
} from '@/constants/roles';

export const INITIAL_STAFF_MEMBERS = [
  {
    id: 'usr-sales-1',
    name: 'Ali Raza',
    role: ROLES.SALES,
    title: 'Lead Sales Representative',
    email: 'ali.raza@glomemall.com',
    phone: '+92 300 1122334',
    territory: 'Lahore & Punjab Central',
    orders: 124,
    sales: 4820.0,
    commissionRate: 5,
    commissionEarned: 241.0,
    convRate: '4.2%',
    rating: '4.9',
    status: 'Active',
    avatar: 'AR',
    permissions: [...DEFAULT_ROLE_PERMISSIONS[ROLES.SALES]],
  },
  {
    id: 'usr-sales-2',
    name: 'Usman Khan',
    role: ROLES.SALES,
    title: 'Senior Sales Representative',
    email: 'usman.khan@glomemall.com',
    phone: '+92 301 4455667',
    territory: 'Islamabad & Rawalpindi',
    orders: 98,
    sales: 3620.0,
    commissionRate: 5,
    commissionEarned: 181.0,
    convRate: '3.8%',
    rating: '4.8',
    status: 'Active',
    avatar: 'UK',
    permissions: [...DEFAULT_ROLE_PERMISSIONS[ROLES.SALES]],
  },
  {
    id: 'usr-sales-3',
    name: 'Ahmed Shah',
    role: ROLES.SALES,
    title: 'Sales Representative',
    email: 'ahmed.shah@glomemall.com',
    phone: '+92 302 7788990',
    territory: 'Karachi South & DHA',
    orders: 76,
    sales: 2980.0,
    commissionRate: 5,
    commissionEarned: 149.0,
    convRate: '3.4%',
    rating: '4.7',
    status: 'Active',
    avatar: 'AS',
    permissions: [...DEFAULT_ROLE_PERMISSIONS[ROLES.SALES]],
  },
  {
    id: 'usr-sales-4',
    name: 'Hassan Ali',
    role: ROLES.SALES,
    title: 'Junior Sales Representative',
    email: 'hassan.ali@glomemall.com',
    phone: '+92 303 9900112',
    territory: 'Faisalabad & Multan',
    orders: 54,
    sales: 2150.0,
    commissionRate: 5,
    commissionEarned: 107.5,
    convRate: '2.9%',
    rating: '4.6',
    status: 'Active',
    avatar: 'HA',
    permissions: [...DEFAULT_ROLE_PERMISSIONS[ROLES.SALES]],
  },
  {
    id: 'usr-sales-5',
    name: 'Zainab Malik',
    role: ROLES.SALES,
    title: 'Sales Representative',
    email: 'zainab.malik@glomemall.com',
    phone: '+92 304 2233445',
    territory: 'Peshawar & KPK',
    orders: 38,
    sales: 1420.0,
    commissionRate: 5,
    commissionEarned: 71.0,
    convRate: '2.6%',
    rating: '4.5',
    status: 'On Leave',
    avatar: 'ZM',
    permissions: [...DEFAULT_ROLE_PERMISSIONS[ROLES.SALES]],
  },
  {
    id: 'usr-admin-2',
    name: 'Bilal Tariq',
    role: ROLES.ADMIN,
    title: 'Store Administrator',
    email: 'bilal.tariq@glomemall.com',
    phone: '+92 305 6677889',
    territory: 'Nationwide Mall Operations',
    orders: 180,
    sales: 8400.0,
    commissionRate: 7,
    commissionEarned: 588.0,
    convRate: '4.6%',
    rating: '5.0',
    status: 'Active',
    avatar: 'BT',
    permissions: [...DEFAULT_ROLE_PERMISSIONS[ROLES.ADMIN]],
  },
  {
    id: 'usr-sec-1',
    name: 'Tariq Mehmood',
    role: ROLES.SECURITY,
    title: 'Chief Security Officer',
    email: 'security@glomemall.com',
    phone: '+92 300 9988112',
    territory: 'Mall Perimeter & Central Vault',
    orders: 0,
    sales: 0.0,
    commissionRate: 0,
    commissionEarned: 0.0,
    convRate: 'N/A',
    rating: '5.0',
    status: 'Active',
    avatar: 'TM',
    permissions: [...DEFAULT_ROLE_PERMISSIONS[ROLES.SECURITY]],
  },
];

const loadInitialStaffList = () => {
  try {
    const saved = localStorage.getItem('glome_staff_list');
    if (saved) return JSON.parse(saved);
  } catch {
    // ignore
  }
  return INITIAL_STAFF_MEMBERS;
};

const loadInitialUser = () => {
  try {
    const saved = localStorage.getItem('glome_user');
    if (saved) {
      const parsed = JSON.parse(saved);
      // Restore permissions if missing
      if (!parsed.permissions || parsed.permissions.length === 0) {
        parsed.permissions = DEFAULT_ROLE_PERMISSIONS[parsed.role] || [];
      }
      return parsed;
    }
  } catch {
    // ignore
  }
  // ✅ FIX: No auto-login fallback — return null so unauthenticated users
  // are treated as guests, not as a hardcoded Super Admin.
  return null;
};

const initialState = {
  user: loadInitialUser(),
  impersonatedUser: null,
  staffList: loadInitialStaffList(),
  accessToken: localStorage.getItem('glome_access_token') || null,
  isAuthReady: true,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials: (state, { payload }) => {
      const userObj = { ...payload.user };
      if (!userObj.permissions) {
        userObj.permissions = DEFAULT_ROLE_PERMISSIONS[userObj.role] || [];
      }
      state.user = userObj;
      state.impersonatedUser = null;
      state.accessToken = payload.accessToken;
      state.isAuthReady = true;
      try {
        localStorage.setItem('glome_user', JSON.stringify(userObj));
        if (payload.accessToken) {
          localStorage.setItem('glome_access_token', payload.accessToken);
        }
      } catch {
        // ignore
      }
    },
    setUser: (state, { payload }) => {
      state.user = payload;
      try {
        localStorage.setItem('glome_user', JSON.stringify(payload));
      } catch {
        // ignore
      }
    },
    switchRole: (state, { payload }) => {
      state.impersonatedUser = null;
      if (payload === 'sales') {
        const leadSales = state.staffList.find((s) => s.id === 'usr-sales-1') || INITIAL_STAFF_MEMBERS[0];
        state.user = {
          id: leadSales.id,
          name: leadSales.name,
          email: leadSales.email,
          role: leadSales.role,
          title: leadSales.title,
          permissions: leadSales.permissions || DEFAULT_ROLE_PERMISSIONS[ROLES.SALES],
        };
      } else if (payload === 'security') {
        const secStaff =
          state.staffList.find((s) => s.id === 'usr-sec-1') ||
          INITIAL_STAFF_MEMBERS.find((s) => s.role === ROLES.SECURITY) || {
            id: 'usr-sec-1',
            name: 'Tariq Mehmood',
            email: 'security@glomemall.com',
            role: ROLES.SECURITY,
            title: 'Chief Security Officer',
            permissions: [...DEFAULT_ROLE_PERMISSIONS[ROLES.SECURITY]],
          };
        state.user = {
          id: secStaff.id,
          name: secStaff.name,
          email: secStaff.email,
          role: secStaff.role,
          title: secStaff.title,
          permissions: secStaff.permissions || DEFAULT_ROLE_PERMISSIONS[ROLES.SECURITY],
        };
      } else {
        state.user = {
          id: 'usr-superadmin-1',
          name: 'Sohail Shabbir',
          email: 'shabbirsohail33@gmail.com',
          role: ROLES.SUPER_ADMIN,
          title: 'Super Administrator',
          permissions: [...DEFAULT_ROLE_PERMISSIONS[ROLES.SUPER_ADMIN]],
        };
      }
      try {
        localStorage.setItem('glome_user', JSON.stringify(state.user));
      } catch {
        // ignore
      }
    },
    updateStaffMember: (state, { payload }) => {
      const { id, role, title, permissions, status, territory, commissionRate } = payload;
      const index = state.staffList.findIndex((s) => s.id === id);
      if (index !== -1) {
        const updated = {
          ...state.staffList[index],
          ...(role && { role }),
          ...(title && { title }),
          ...(permissions && { permissions }),
          ...(status && { status }),
          ...(territory && { territory }),
          ...(commissionRate !== undefined && { commissionRate }),
        };
        state.staffList[index] = updated;

        // If the current user or impersonated user is this staff member, update their session too!
        if (state.user && state.user.id === id) {
          state.user = {
            ...state.user,
            role: updated.role,
            title: updated.title,
            permissions: updated.permissions,
          };
          try {
            localStorage.setItem('glome_user', JSON.stringify(state.user));
          } catch {
            // ignore
          }
        }
        if (state.impersonatedUser && state.impersonatedUser.id === id) {
          state.impersonatedUser = {
            ...state.impersonatedUser,
            role: updated.role,
            title: updated.title,
            permissions: updated.permissions,
          };
        }

        try {
          localStorage.setItem('glome_staff_list', JSON.stringify(state.staffList));
        } catch {
          // ignore
        }
      }
    },
    promoteStaffMember: (state, { payload }) => {
      const { id, targetRole } = payload;
      const index = state.staffList.findIndex((s) => s.id === id);
      if (index !== -1) {
        const newRole = targetRole || ROLES.ADMIN;
        const newTitle = ROLE_LABELS[newRole] || 'Store Administrator';
        const newPerms = [...(DEFAULT_ROLE_PERMISSIONS[newRole] || [])];

        state.staffList[index] = {
          ...state.staffList[index],
          role: newRole,
          title: newTitle,
          permissions: newPerms,
        };

        if (state.user && state.user.id === id) {
          state.user.role = newRole;
          state.user.title = newTitle;
          state.user.permissions = newPerms;
          try {
            localStorage.setItem('glome_user', JSON.stringify(state.user));
          } catch {
            // ignore
          }
        }

        try {
          localStorage.setItem('glome_staff_list', JSON.stringify(state.staffList));
        } catch {
          // ignore
        }
      }
    },
    addStaffMember: (state, { payload }) => {
      const newId = `usr-staff-${Date.now().toString().slice(-4)}`;
      const initials = payload.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);

      const newMember = {
        id: newId,
        name: payload.name,
        role: payload.role || ROLES.SALES,
        title: payload.title || ROLE_LABELS[payload.role || ROLES.SALES],
        email: payload.email,
        phone: payload.phone || '+92 300 0000000',
        territory: payload.territory || 'Unassigned Region',
        orders: 0,
        sales: 0.0,
        commissionRate: payload.commissionRate || 5,
        commissionEarned: 0.0,
        convRate: '0.0%',
        rating: '5.0',
        status: 'Active',
        avatar: initials || 'ST',
        permissions: payload.permissions || [...DEFAULT_ROLE_PERMISSIONS[payload.role || ROLES.SALES]],
      };

      state.staffList.push(newMember);
      try {
        localStorage.setItem('glome_staff_list', JSON.stringify(state.staffList));
      } catch {
        // ignore
      }
    },
    deleteStaffMember: (state, { payload }) => {
      state.staffList = state.staffList.filter((s) => s.id !== payload);
      try {
        localStorage.setItem('glome_staff_list', JSON.stringify(state.staffList));
      } catch {
        // ignore
      }
    },
    resetStaffDefaults: (state) => {
      state.staffList = INITIAL_STAFF_MEMBERS;
      try {
        localStorage.setItem('glome_staff_list', JSON.stringify(INITIAL_STAFF_MEMBERS));
      } catch {
        // ignore
      }
    },
    impersonateStaff: (state, { payload }) => {
      // Allows Super Admin to view the mall dashboard as this staff member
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
        // ✅ FIX: Clear cart and wishlist on logout so they don't leak to
        // the next user who logs in on the same browser.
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
  switchRole,
  updateStaffMember,
  promoteStaffMember,
  addStaffMember,
  deleteStaffMember,
  resetStaffDefaults,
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
export const selectStaffList = (state) => state.auth.staffList;
export const selectAccessToken = (state) => state.auth.accessToken;
export const selectIsAuthReady = (state) => state.auth.isAuthReady;

/**
 * bootstrapSession — called once on app mount from RootLayout.
 *
 * Attempts to silently restore the user's session using the httpOnly
 * refresh-token cookie. On success:
 *   1. Stores the new access token and user profile in Redux/localStorage.
 *   2. Dispatches setCartUser so the cart module loads the correct
 *      user-scoped localStorage key.
 * On failure: silently treats the visitor as a guest (no redirect).
 *
 * NOTE: api and setCartUser are imported lazily inside the thunk body
 * to break the circular dependency chain:
 *   authSlice -> api -> authSlice (for token selector)
 * At runtime Vite resolves these correctly since both modules are
 * already in the same bundle chunk.
 */
export const bootstrapSession = () => async (dispatch) => {
  try {
    const [{ api }, { setCartUser }] = await Promise.all([
      import('@/lib/api'),
      import('@/features/cart/cartSlice'),
    ]);
    const { data: res } = await api.post('/auth/refresh');
    const { accessToken, user } = res?.data ?? {};
    if (accessToken && user) {
      dispatch(setCredentials({ accessToken, user }));
      // ✅ Scope the cart to this user immediately after session restore.
      dispatch(setCartUser(user._id || user.id));
    }
  } catch {
    // No valid session — visitor remains a guest. No action needed.
  }
};
