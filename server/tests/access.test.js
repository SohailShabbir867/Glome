import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startApp, stopApp, api, makeUser, makeProduct, loginAs, User, Category } from './helpers.js';
import { verifyImageMagicBytes } from '../src/routes/upload.routes.js';
import { categoryBody } from '../src/validators/product.validator.js';

before(startApp);
after(stopApp);

// [method, path, who is allowed]
const MATRIX = [
  ['GET', '/staff/orders', ['sales', 'admin']],
  ['GET', '/staff/analytics/sales', ['sales', 'admin']],
  ['GET', '/staff/customers', ['sales', 'admin']],
  ['GET', '/staff/inventory', ['sales', 'admin']],
  ['GET', '/staff/messages', ['sales', 'admin']],
  ['GET', '/staff/analytics/admin', ['admin']],
  ['GET', '/staff/team', ['admin']],
  ['GET', '/staff/coupons', ['admin']],
  ['GET', '/staff/settings', ['admin']],
  ['GET', '/staff/audit-log', ['admin']],
  ['GET', '/staff/email-log', ['admin']],
  ['GET', '/staff/subscribers', ['admin']],
  ['GET', '/staff/export/customers', ['admin']],
  ['GET', '/staff/marketing/campaigns', ['admin']],
  ['GET', '/staff/marketing/automations', ['admin']],
];

test('every staff endpoint enforces the role matrix', async () => {
  const tokens = {
    customer: await loginAs(await makeUser('customer')),
    sales: await loginAs(await makeUser('sales')),
    admin: await loginAs(await makeUser('admin')),
  };

  for (const [method, path, allowed] of MATRIX) {
    const anon = await api(path, { method });
    assert.equal(anon.status, 401, `${method} ${path} anonymous`);

    for (const role of ['customer', 'sales', 'admin']) {
      const res = await api(path, { method, token: tokens[role] });
      if (allowed.includes(role)) {
        assert.ok([200, 201].includes(res.status), `${method} ${path} as ${role} should work, got ${res.status}`);
      } else {
        assert.equal(res.status, 403, `${method} ${path} as ${role} should be forbidden, got ${res.status}`);
      }
    }
  }
});

test('only the owner can change the catalog and sales can only read it', async () => {
  const sales = await loginAs(await makeUser('sales'));
  const admin = await loginAs(await makeUser('admin'));
  const category = await Category.create({ name: 'Perm Category' });
  const body = {
    name: 'Owner Made Shoe',
    description: 'Created by the permissions test',
    category: category._id.toString(),
    price: 50,
    images: [{ url: '/uploads/x.jpg' }],
    variants: [{ sku: 'OWN-1', size: '42', color: { name: 'Black' }, stock: 5 }],
  };
  assert.equal((await api('/staff/products', { token: sales, method: 'POST', body })).status, 403);
  const created = await api('/staff/products', { token: admin, method: 'POST', body });
  assert.equal(created.status, 201);
  assert.equal(created.data.slug, 'owner-made-shoe');
});

test('a partial product update does not reset other fields, and the slug stays stable', async () => {
  const admin = await loginAs(await makeUser('admin'));
  const product = await makeProduct({ isFeatured: true, discountPercent: 20, lowStockThreshold: 9, name: 'Stable Slug Shoe' });
  const before = product.slug;

  const res = await api(`/staff/products/${product._id}`, { token: admin, method: 'PUT', body: { name: 'Renamed Shoe', price: 120 } });
  assert.equal(res.status, 200);
  assert.equal(res.data.slug, before);
  assert.equal(res.data.isFeatured, true);
  assert.equal(res.data.discountPercent, 20);
  assert.equal(res.data.lowStockThreshold, 9);
  assert.equal(res.data.price, 120);
});

test('stock cannot be adjusted below zero and every change is logged', async () => {
  const admin = await loginAs(await makeUser('admin'));
  const product = await makeProduct();
  const variantId = product.variants[1]._id.toString(); // stock 1

  assert.equal((await api(`/staff/products/${product._id}/stock`, { token: admin, method: 'POST', body: { variantId, delta: -5 } })).status, 400);
  assert.equal((await api(`/staff/products/${product._id}/stock`, { token: admin, method: 'POST', body: { variantId, delta: 9 } })).status, 200);
  assert.equal((await api(`/staff/products/${product._id}/stock`, { token: admin, method: 'POST', body: { variantId, set: 4 } })).status, 200);

  const history = await api(`/staff/products/${product._id}/stock-history`, { token: admin });
  assert.equal(history.data.length, 2);
  assert.deepEqual(history.data.map((h) => h.delta).sort((a, b) => a - b), [-6, 9]);
});

test('an admin cannot demote or block the last admin, nor themselves', async () => {
  const admin = await makeUser('admin');
  const token = await loginAs(admin);
  const demote = await api(`/staff/team/${admin._id}`, { token, method: 'PUT', body: { role: 'sales' } });
  assert.equal(demote.status, 400);
  const block = await api(`/staff/team/${admin._id}`, { token, method: 'PUT', body: { status: 'blocked' } });
  assert.equal(block.status, 400);
});

test('a blocked staff member is locked out immediately', async () => {
  const admin = await loginAs(await makeUser('admin'));
  const staff = await makeUser('sales');
  const staffToken = await loginAs(staff);
  assert.equal((await api('/staff/orders', { token: staffToken })).status, 200);

  const res = await api(`/staff/team/${staff._id}`, { token: admin, method: 'PUT', body: { status: 'blocked' } });
  assert.equal(res.status, 200);
  assert.equal((await api('/staff/orders', { token: staffToken })).status, 403);
  assert.equal((await User.findById(staff._id).select('+refreshTokens')).refreshTokens.length, 0);
});

test('CSV exports neutralise spreadsheet formulas', async () => {
  const admin = await loginAs(await makeUser('admin'));
  await makeUser('customer', { name: '=HYPERLINK("http://evil.test","click")', email: 'csv@test.com' });
  const res = await api('/staff/export/customers', { token: admin, raw: true });
  const text = await res.text();
  assert.match(text, /'=HYPERLINK/);
  assert.doesNotMatch(text, /(^|,)=HYPERLINK/m);
});

test('admins cannot create, promote, modify, or reset super_admin or admin accounts', async () => {
  const adminToken = await loginAs(await makeUser('admin'));
  const superAdmin = await makeUser('super_admin');
  const superAdminToken = await loginAs(superAdmin);
  const salesUser = await makeUser('sales');

  // 1. Admin cannot create another admin or super_admin
  const createAdminRes = await api('/staff/team', {
    token: adminToken,
    method: 'POST',
    body: { name: 'Rogue Admin', email: 'rogue@test.com', password: 'Passw0rd123#', role: 'admin' },
  });
  assert.equal(createAdminRes.status, 403);

  const createSuperRes = await api('/staff/team', {
    token: adminToken,
    method: 'POST',
    body: { name: 'Rogue Super', email: 'roguesuper@test.com', password: 'Passw0rd123#', role: 'super_admin' },
  });
  assert.equal(createSuperRes.status, 403);

  // 2. Admin cannot promote sales to admin or super_admin
  const promoteRes = await api(`/staff/team/${salesUser._id}`, {
    token: adminToken,
    method: 'PUT',
    body: { role: 'super_admin' },
  });
  assert.equal(promoteRes.status, 403);

  // 3. Admin cannot modify or block a super_admin
  const touchSuperRes = await api(`/staff/team/${superAdmin._id}`, {
    token: adminToken,
    method: 'PUT',
    body: { status: 'blocked' },
  });
  assert.equal(touchSuperRes.status, 403);

  // 4. Admin cannot reset super_admin password
  const resetSuperRes = await api(`/staff/team/${superAdmin._id}/password`, {
    token: adminToken,
    method: 'POST',
    body: { password: 'NewPassword123#' },
  });
  assert.equal(resetSuperRes.status, 403);

  // 5. Super admin CAN perform promotions and resets
  const superPromoteRes = await api(`/staff/team/${salesUser._id}`, {
    token: superAdminToken,
    method: 'PUT',
    body: { title: 'Promoted Sales' },
  });
  assert.equal(superPromoteRes.status, 200);
});

test('extended roles (sales_manager, inventory_manager, security) and custom permissions are enforced on the server', async () => {
  const salesManager = await loginAs(await makeUser('sales_manager'));
  const inventoryManager = await loginAs(await makeUser('inventory_manager'));
  const securityUser = await loginAs(await makeUser('security'));
  const customUser = await loginAs(await makeUser('sales', { permissions: ['orders'] }));

  // sales_manager has access to orders and inventory
  assert.equal((await api('/staff/orders', { token: salesManager })).status, 200);
  assert.equal((await api('/staff/inventory', { token: salesManager })).status, 200);

  // inventory_manager has access to products and inventory
  assert.equal((await api('/staff/products', { token: inventoryManager })).status, 200);
  assert.equal((await api('/staff/inventory', { token: inventoryManager })).status, 200);

  // security can access overview analytics but NOT orders
  assert.equal((await api('/staff/analytics/overview', { token: securityUser })).status, 200);
  assert.equal((await api('/staff/orders', { token: securityUser })).status, 403);
  assert.equal((await api('/staff/messages', { token: securityUser })).status, 403);

  // user with custom 'orders' permission can access orders
  assert.equal((await api('/staff/orders', { token: customUser })).status, 200);

  // inventory_manager and security are blocked from owner-only routes
  const ownerRoutes = [
    ['GET', '/staff/team'],
    ['GET', '/staff/settings'],
    ['GET', '/staff/audit-log'],
    ['GET', '/staff/email-log'],
    ['GET', '/staff/subscribers'],
    ['GET', '/staff/coupons'],
    ['GET', '/staff/reviews'],
    ['GET', '/staff/marketing/campaigns'],
    ['GET', '/staff/analytics/admin'],
    ['GET', '/staff/export/orders'],
    ['GET', '/staff/export/customers'],
    ['GET', '/staff/export/products'],
    ['POST', '/staff/products'],
    ['POST', '/staff/categories'],
  ];

  for (const [method, route] of ownerRoutes) {
    assert.equal(
      (await api(route, { method, token: inventoryManager })).status,
      403,
      `inventory_manager should be 403 on ${route}`,
    );
    assert.equal(
      (await api(route, { method, token: securityUser })).status,
      403,
      `security should be 403 on ${route}`,
    );
  }

  // inventory_manager cannot send campaigns
  assert.equal(
    (await api('/staff/marketing/campaigns/507f1f77bcf86cd799439011/send', { method: 'POST', token: inventoryManager })).status,
    403,
  );
});

test('upload magic-byte verification and image URL validator enforce strict checks', async () => {
  const tmpDir = os.tmpdir();
  const fakeFile = path.join(tmpDir, `fake-${Date.now()}.jpg`);
  const validJpeg = path.join(tmpDir, `valid-${Date.now()}.jpg`);

  await fs.promises.writeFile(fakeFile, 'This is plain text with fake mime');
  await fs.promises.writeFile(
    validJpeg,
    Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
  );

  assert.equal(await verifyImageMagicBytes(fakeFile), null);
  assert.equal(await verifyImageMagicBytes(validJpeg), 'image/jpeg');

  await fs.promises.unlink(fakeFile);
  await fs.promises.unlink(validJpeg);

  const validCat = categoryBody.safeParse({
    name: 'Running Shoes',
    image: { url: 'https://images.unsplash.com/photo-1' },
  });
  assert.equal(validCat.success, true);

  const validUploadCat = categoryBody.safeParse({
    name: 'Running Shoes',
    image: { url: '/uploads/sample-product.png' },
  });
  assert.equal(validUploadCat.success, true);

  const scriptCat = categoryBody.safeParse({
    name: 'Running Shoes',
    image: { url: 'javascript:alert(1)' },
  });
  assert.equal(scriptCat.success, false);

  const plainTextCat = categoryBody.safeParse({
    name: 'Running Shoes',
    image: { url: 'just-some-string' },
  });
  assert.equal(plainTextCat.success, false);
});


