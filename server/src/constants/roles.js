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

// Roles allowed to access the admin portal
export const ADMIN_ROLES = [
  ROLES.SUPER_ADMIN,
  ROLES.ADMIN,
  ROLES.INVENTORY_MANAGER,
];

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
  ],
  [ROLES.ADMIN]: [
    'dashboard', 'security', 'orders', 'packing', 'deliveries', 'exchanges',
    'earnings', 'products', 'inventory', 'customers', 'messages', 'reports',
    'payments', 'discounts', 'automations', 'settings',
  ],
  [ROLES.SECURITY]: [
    'dashboard', 'security', 'messages', 'settings',
  ],
  [ROLES.SALES_MANAGER]: [
    'dashboard', 'orders', 'packing', 'deliveries', 'exchanges',
    'earnings', 'inventory', 'customers', 'messages', 'reports',
  ],
  [ROLES.INVENTORY_MANAGER]: [
    'dashboard', 'products', 'inventory', 'packing', 'deliveries',
    'orders', 'reports',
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

