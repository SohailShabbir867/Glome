// The three roles of the store. These strings match the server exactly.
//   customer -> shops in the storefront
//   sales    -> runs daily operations: orders, shipping, exchanges, customer messages
//   admin    -> the store owner: everything, plus products, marketing, team and settings
export const ROLES = Object.freeze({
  CUSTOMER: 'customer',
  SALES: 'sales',
  ADMIN: 'admin',
});

export const ROLE_LABELS = Object.freeze({
  [ROLES.CUSTOMER]: 'Customer',
  [ROLES.SALES]: 'Sales',
  [ROLES.ADMIN]: 'Owner',
});

export const ROLE_DESCRIPTIONS = Object.freeze({
  [ROLES.ADMIN]: 'Full access: products, marketing, team, reports and settings.',
  [ROLES.SALES]: 'Confirms and ships orders, handles exchanges and answers customers.',
  [ROLES.CUSTOMER]: 'Shops, tracks orders and manages their account.',
});

export const STAFF_ROLES = [ROLES.SALES, ROLES.ADMIN];

// Where each role lands after signing in.
export const HOME_BY_ROLE = Object.freeze({
  [ROLES.CUSTOMER]: '/',
  [ROLES.SALES]: '/sales',
  [ROLES.ADMIN]: '/admin',
});

export const isStaff = (user) => Boolean(user && STAFF_ROLES.includes(user.role));
