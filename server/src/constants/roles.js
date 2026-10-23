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

// Roles allowed to access CCTV and Security surveillance streams
export const SECURITY_ROLES = [
  ROLES.SECURITY,
  ROLES.ADMIN,
  ROLES.SUPER_ADMIN,
];

export const USER_STATUS = Object.freeze({
  ACTIVE: 'active',
  BLOCKED: 'blocked',
});

