import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ADMIN_SECTION_PERMISSIONS, canAccessAdminSection } from '../src/routes/adminRouteAccess.js';

test('scoped admins can open only sections granted by their permissions', () => {
  const ordersAdmin = { role: 'admin', permissions: ['orders'] };
  const catalogAdmin = { role: 'admin', permissions: ['products'] };
  const marketingAdmin = { role: 'admin', permissions: ['marketing'] };
  const settingsAdmin = { role: 'admin', permissions: ['settings'] };
  const staffAdmin = { role: 'admin', permissions: ['staff'] };

  assert.equal(canAccessAdminSection(ordersAdmin, 'orders'), true);
  assert.equal(canAccessAdminSection(ordersAdmin, 'products'), false);
  assert.equal(canAccessAdminSection(catalogAdmin, 'products'), true);
  assert.equal(canAccessAdminSection(catalogAdmin, 'orders'), false);
  assert.equal(canAccessAdminSection(marketingAdmin, 'campaigns'), true);
  assert.equal(canAccessAdminSection(marketingAdmin, 'settings'), false);
  assert.equal(canAccessAdminSection(settingsAdmin, 'settings'), true);
  assert.equal(canAccessAdminSection(staffAdmin, 'team'), false);
  assert.equal(canAccessAdminSection(ordersAdmin, 'team'), false);
});

test('full admins and super admins retain their existing route access', () => {
  const fullAdmin = { role: 'admin', permissions: ['orders', 'products', 'settings', 'staff', 'marketing'] };
  const superAdmin = { role: 'super_admin', permissions: [] };

  for (const section of ['orders', 'products', 'settings', 'campaigns']) {
    assert.equal(canAccessAdminSection(fullAdmin, section), true);
  }
  for (const section of ['orders', 'products', 'settings', 'team', 'campaigns']) {
    assert.equal(canAccessAdminSection(superAdmin, section), true);
  }
});

test('sensitive admin sections map to their established sidebar permission keys', () => {
  assert.deepEqual(
    Object.fromEntries(['orders', 'products', 'settings', 'team', 'campaigns'].map((section) => [section, ADMIN_SECTION_PERMISSIONS[section]])),
    { orders: 'orders', products: 'products', settings: 'settings', team: 'staff', campaigns: 'marketing' },
  );
});
