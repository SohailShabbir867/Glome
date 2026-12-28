// Single source of truth for roles. Never type these strings by hand elsewhere.
//   customer    -> buys things
//   admin       -> store administrator: products, stocks, offers, orders, reports, customers, settings
//   super_admin -> supreme owner authority across all store modules & team management
export const ROLES = Object.freeze({
  CUSTOMER: 'customer',
  ADMIN: 'admin',
  SUPER_ADMIN: 'super_admin',
});

export const ROLE_LIST = Object.values(ROLES);

export const ROLE_LABELS = Object.freeze({
  [ROLES.CUSTOMER]: 'Customer',
  [ROLES.ADMIN]: 'Store Administrator',
  [ROLES.SUPER_ADMIN]: 'Super Administrator',
});

export const ROLE_DESCRIPTIONS = Object.freeze({
  [ROLES.SUPER_ADMIN]: 'Full platform owner with authority over all store modules, stock, offers, team accounts, and system settings.',
  [ROLES.ADMIN]: 'Store administrator responsible for managing products, warehouse stock, offers & coupons, orders, reports, and customer support.',
  [ROLES.CUSTOMER]: 'Registered customer with shopping cart, order history, and wishlist privileges.',
});

// Roles that can enter the admin dashboard.
export const STAFF_ROLES = Object.freeze([
  ROLES.SUPER_ADMIN,
  ROLES.ADMIN,
]);

// Roles allowed to access the admin portal
export const ADMIN_ROLES = Object.freeze([
  ROLES.SUPER_ADMIN,
  ROLES.ADMIN,
]);

// Dedicated owner role group
export const OWNER_ROLES = Object.freeze([
  ROLES.SUPER_ADMIN,
  ROLES.ADMIN,
]);

// Roles with warehouse inventory & catalog management rights
export const INVENTORY_ROLES = Object.freeze([
  ROLES.SUPER_ADMIN,
  ROLES.ADMIN,
]);

// Legacy alias kept for route/service compatibility (strictly admin-only)
export const SALES_ROLES = ADMIN_ROLES;

// Dedicated fine-grained permission keys
export const PERMISSIONS = Object.freeze({
  STORE_SETTINGS: 'store.settings',
  STAFF_MANAGE: 'staff.manage',
  MARKETING_SEND: 'marketing.send',
  MARKETING_MANAGE: 'marketing.manage',
  COUPONS_MANAGE: 'coupons.manage',
  ORDERS_ASSIGN: 'orders.assign',
  ORDERS_REFUND: 'orders.refund',
  PAYMENTS_RECORD: 'payments.record',
  CUSTOMERS_BLOCK: 'customers.block',
  REVIEWS_DELETE: 'reviews.delete',
  LOGS_VIEW: 'logs.view',
  REPORTS_VIEW: 'reports.view',
  EXPORTS_MANAGE: 'exports.manage',
  PRODUCTS_MANAGE: 'products.manage',
  INVENTORY_ADJUST: 'inventory.adjust',
});

const ADMIN_PERMISSIONS = [
  'dashboard', 'orders', 'exchanges', 'products', 'inventory', 'reviews',
  'customers', 'messages', 'reports', 'payments', 'discounts', 'marketing',
  'automations', 'settings',
  'store.settings', 'marketing.send', 'marketing.manage', 'staff.manage',
  'coupons.manage', 'orders.assign', 'orders.refund', 'payments.record',
  'customers.block', 'reviews.delete', 'logs.view',
  'reports.view', 'exports.manage', 'products.manage', 'inventory.adjust',
];

export const DEFAULT_ROLE_PERMISSIONS = Object.freeze({
  [ROLES.SUPER_ADMIN]: [...ADMIN_PERMISSIONS, 'staff'],
  [ROLES.ADMIN]: ADMIN_PERMISSIONS,
  [ROLES.CUSTOMER]: [],
});

export const hasPermission = (user, moduleKey) => {
  if (!user) return false;
  if (user.role === ROLES.SUPER_ADMIN) return true;
  if (!STAFF_ROLES.includes(user.role)) return false;
  if (moduleKey === 'staff') return user.role === ROLES.SUPER_ADMIN;
  if (Array.isArray(user.permissions) && user.permissions.length > 0) {
    return user.permissions.includes(moduleKey);
  }
  const defaultPerms = DEFAULT_ROLE_PERMISSIONS[user.role] || [];
  return defaultPerms.includes(moduleKey);
};

export const USER_STATUS = Object.freeze({
  ACTIVE: 'active',
  BLOCKED: 'blocked',
});
