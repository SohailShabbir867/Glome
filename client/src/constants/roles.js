// Role and Permission Architecture for Glome Mall (Admin-Only Operations)
export const ROLES = Object.freeze({
  CUSTOMER: 'customer',
  ADMIN: 'admin',
  SUPER_ADMIN: 'super_admin',
});

export const ROLE_LABELS = Object.freeze({
  [ROLES.CUSTOMER]: 'Customer',
  [ROLES.ADMIN]: 'Store Administrator',
  [ROLES.SUPER_ADMIN]: 'Super Administrator',
});

export const ROLE_DESCRIPTIONS = Object.freeze({
  [ROLES.SUPER_ADMIN]: 'Platform owner with full authority over catalog, warehouse stock, offers, orders, analytics, team accounts, and store settings.',
  [ROLES.ADMIN]: 'Store administrator responsible for managing products, warehouse stock, offers & coupons, orders, reports, and customer support.',
  [ROLES.CUSTOMER]: 'Registered customer with shopping cart, order history, and wishlist privileges.',
});

export const ADMIN_ROLES = [ROLES.SUPER_ADMIN, ROLES.ADMIN];
export const OWNER_ROLES = [ROLES.SUPER_ADMIN, ROLES.ADMIN];
export const INVENTORY_ROLES = [ROLES.SUPER_ADMIN, ROLES.ADMIN];

const ADMIN_DEFAULT_PERMS = [
  'dashboard',
  'orders',
  'exchanges',
  'products',
  'inventory',
  'reviews',
  'customers',
  'messages',
  'reports',
  'payments',
  'discounts',
  'marketing',
  'automations',
  'settings',
];

export const DEFAULT_ROLE_PERMISSIONS = Object.freeze({
  [ROLES.SUPER_ADMIN]: [...ADMIN_DEFAULT_PERMS, 'staff'],
  [ROLES.ADMIN]: ADMIN_DEFAULT_PERMS,
  [ROLES.CUSTOMER]: [],
});

export const hasPermission = (user, moduleKey) => {
  if (!user) return false;
  if (user.role === ROLES.SUPER_ADMIN) return true;
  if (moduleKey === 'staff') return user.role === ROLES.SUPER_ADMIN;
  if (Array.isArray(user.permissions) && user.permissions.length > 0) {
    return user.permissions.includes(moduleKey);
  }
  const defaultPerms = DEFAULT_ROLE_PERMISSIONS[user.role] || [];
  return defaultPerms.includes(moduleKey);
};

// Where each role lands after login
export const HOME_BY_ROLE = Object.freeze({
  [ROLES.CUSTOMER]: '/',
  [ROLES.ADMIN]: '/admin',
  [ROLES.SUPER_ADMIN]: '/admin',
});
