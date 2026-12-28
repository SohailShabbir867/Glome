import { hasPermission } from '../constants/roles.js';

export const ADMIN_SECTION_PERMISSIONS = Object.freeze({
  orders: 'orders',
  exchanges: 'exchanges',
  products: 'products',
  inventory: 'inventory',
  reviews: 'reviews',
  customers: 'customers',
  messages: 'messages',
  campaigns: 'marketing',
  automations: 'automations',
  offers: 'discounts',
  coupons: 'discounts',
  reports: 'reports',
  team: 'staff',
  activity: 'dashboard',
  settings: 'settings',
});

export const canAccessAdminSection = (user, section) => {
  const permissionKey = ADMIN_SECTION_PERMISSIONS[section];
  return Boolean(permissionKey && hasPermission(user, permissionKey));
};
