// Single source of truth for roles. Never type these strings by hand elsewhere.
//   customer          -> buys things
//   sales             -> handles orders, fulfilment, exchanges and customer messages
//   sales_manager     -> leads sales team, order dispatch and commission oversight
//   inventory_manager -> controls warehouse stock, restock and catalog
//   security          -> monitors live CCTV surveillance, NVR playback and security alerts
//   admin             -> the store owner: products, reports, discounts, settings
//   super_admin       -> supreme owner authority across all store modules & staff management
export const ROLES = Object.freeze({
  CUSTOMER: 'customer',
  SALES: 'sales',
  SALES_MANAGER: 'sales_manager',
  INVENTORY_MANAGER: 'inventory_manager',
  SECURITY: 'security',
  ADMIN: 'admin',
  SUPER_ADMIN: 'super_admin',
});

export const ROLE_LIST = Object.values(ROLES);

// Roles that can enter the staff dashboards.
export const STAFF_ROLES = [
  ROLES.SALES,
  ROLES.SALES_MANAGER,
  ROLES.INVENTORY_MANAGER,
  ROLES.SECURITY,
  ROLES.ADMIN,
  ROLES.SUPER_ADMIN,
];

// Roles allowed to access the admin portal (store owners only)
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
  ROLES.INVENTORY_MANAGER,
]);

// Dedicated fine-grained permission keys - decoupled from UI tab keys
export const PERMISSIONS = Object.freeze({
  STORE_SETTINGS: 'store.settings',
  STAFF_MANAGE: 'staff.manage',
  MARKETING_SEND: 'marketing.send',
  MARKETING_MANAGE: 'marketing.manage',
  COUPONS_MANAGE: 'coupons.manage',
  ORDERS_ASSIGN: 'orders.assign',
  CUSTOMERS_BLOCK: 'customers.block',
  REVIEWS_DELETE: 'reviews.delete',
  LOGS_VIEW: 'logs.view',
  REPORTS_VIEW: 'reports.view',
  EXPORTS_MANAGE: 'exports.manage',
  PRODUCTS_MANAGE: 'products.manage',
  INVENTORY_ADJUST: 'inventory.adjust',
});

// Roles allowed to access the sales portal
export const SALES_ROLES = [
  ROLES.SUPER_ADMIN,
  ROLES.ADMIN,
  ROLES.SALES_MANAGER,
  ROLES.SALES,
  ROLES.INVENTORY_MANAGER,
];

// Roles allowed to access CCTV and Security surveillance streams
export const SECURITY_ROLES = [
  ROLES.SECURITY,
  ROLES.ADMIN,
  ROLES.SUPER_ADMIN,
];

export const DEFAULT_ROLE_PERMISSIONS = Object.freeze({
  [ROLES.SUPER_ADMIN]: [
    'dashboard', 'security', 'orders', 'packing', 'deliveries', 'exchanges',
    'earnings', 'products', 'inventory', 'customers', 'messages', 'reports',
    'payments', 'discounts', 'automations', 'staff', 'settings',
    'store.settings', 'marketing.send', 'marketing.manage', 'staff.manage',
    'coupons.manage', 'orders.assign', 'customers.block', 'reviews.delete', 'logs.view',
    'reports.view', 'exports.manage', 'products.manage', 'inventory.adjust',
  ],
  [ROLES.ADMIN]: [
    'dashboard', 'security', 'orders', 'packing', 'deliveries', 'exchanges',
    'earnings', 'products', 'inventory', 'customers', 'messages', 'reports',
    'payments', 'discounts', 'automations', 'settings',
    'store.settings', 'marketing.send', 'marketing.manage', 'staff.manage',
    'coupons.manage', 'orders.assign', 'customers.block', 'reviews.delete', 'logs.view',
    'reports.view', 'exports.manage', 'products.manage', 'inventory.adjust',
  ],
  [ROLES.SECURITY]: [
    'dashboard', 'security', 'messages',
  ],
  [ROLES.SALES_MANAGER]: [
    'dashboard', 'orders', 'packing', 'deliveries', 'exchanges',
    'earnings', 'inventory', 'customers', 'messages', 'reports',
    'orders.assign',
  ],
  [ROLES.INVENTORY_MANAGER]: [
    'dashboard', 'products', 'inventory', 'packing', 'deliveries',
    'orders', 'reports', 'inventory.adjust',
  ],
  [ROLES.SALES]: [
    'dashboard', 'orders', 'packing', 'deliveries', 'exchanges',
    'inventory', 'messages', 'earnings',
  ],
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

export const USER_STATUS = Object.freeze({
  ACTIVE: 'active',
  BLOCKED: 'blocked',
});

