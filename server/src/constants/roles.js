// Single source of truth for roles. Never type these strings by hand elsewhere.
//   customer -> buys things
//   sales    -> handles orders, fulfilment, exchanges and customer messages
//   admin    -> the store owner: everything, including staff, marketing and settings
export const ROLES = Object.freeze({
  CUSTOMER: 'customer',
  SALES: 'sales',
  ADMIN: 'admin',
});

export const ROLE_LIST = Object.values(ROLES);

// Roles that can enter the staff dashboards.
export const STAFF_ROLES = [ROLES.SALES, ROLES.ADMIN];

export const USER_STATUS = Object.freeze({
  ACTIVE: 'active',
  BLOCKED: 'blocked',
});
