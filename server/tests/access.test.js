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
  ['GET', '/staff/orders', ['admin']],
  ['GET', '/staff/analytics/sales', ['admin']],
  ['GET', '/staff/customers', ['admin']],
  ['GET', '/staff/inventory', ['admin']],
  ['GET', '/staff/messages', ['admin']],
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
    admin: await loginAs(await makeUser('admin')),
  };

  for (const [method, path, allowed] of MATRIX) {
    const anon = await api(path, { method });
    assert.equal(anon.status, 401, `${method} ${path} anonymous`);

    for (const role of ['customer', 'admin']) {
      const res = await api(path, { method, token: tokens[role] });
      if (allowed.includes(role)) {
        assert.ok([200, 201].includes(res.status), `${method} ${path} as ${role} should work, got ${res.status}`);
      } else {
        assert.equal(res.status, 403, `${method} ${path} as ${role} should be forbidden, got ${res.status}`);
      }
    }
  }
});

test('customers cannot change the catalog and admins can manage it', async () => {
  const customer = await loginAs(await makeUser('customer'));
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
  assert.equal((await api('/staff/products', { token: customer, method: 'POST', body })).status, 403);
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
  const demote = await api(`/staff/team/${admin._id}`, { token, method: 'PUT', body: { role: 'super_admin' } });
  assert.equal(demote.status, 403);
  const block = await api(`/staff/team/${admin._id}`, { token, method: 'PUT', body: { status: 'blocked' } });
  assert.equal(block.status, 400);
});

test('a blocked admin is locked out immediately', async () => {
  const superAdmin = await loginAs(await makeUser('super_admin'));
  const staff = await makeUser('admin');
  const staffToken = await loginAs(staff);
  assert.equal((await api('/staff/orders', { token: staffToken })).status, 200);

  const res = await api(`/staff/team/${staff._id}`, { token: superAdmin, method: 'PUT', body: { status: 'blocked' } });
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
  const otherAdmin = await makeUser('admin');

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

  // 2. Admin cannot promote admin to super_admin
  const promoteRes = await api(`/staff/team/${otherAdmin._id}`, {
    token: adminToken,
    method: 'PUT',
    body: { role: 'super_admin' },
  });
  assert.equal(promoteRes.status, 403);

  // 3. Admin cannot modify, demote, or block a super_admin
  const touchSuperRes = await api(`/staff/team/${superAdmin._id}`, {
    token: adminToken,
    method: 'PUT',
    body: { status: 'blocked' },
  });
  assert.equal(touchSuperRes.status, 403);

  const demoteSuperRes = await api(`/staff/team/${superAdmin._id}`, {
    token: adminToken,
    method: 'PUT',
    body: { role: 'admin', name: 'Tampered Super' },
  });
  assert.equal(demoteSuperRes.status, 403);

  // 4. Admin cannot reset super_admin password
  const resetSuperRes = await api(`/staff/team/${superAdmin._id}/password`, {
    token: adminToken,
    method: 'POST',
    body: { password: 'NewPassword123#' },
  });
  assert.equal(resetSuperRes.status, 403);

  // 5. Super admin CAN update admin accounts
  const superPromoteRes = await api(`/staff/team/${otherAdmin._id}`, {
    token: superAdminToken,
    method: 'PUT',
    body: { title: 'Senior Store Admin' },
  });
  assert.equal(superPromoteRes.status, 200);
});

test('custom permissions and customer restrictions are enforced on the server', async () => {
  const adminToken = await loginAs(await makeUser('admin'));
  const customerToken = await loginAs(await makeUser('customer'));
  const restrictedAdmin = await loginAs(await makeUser('admin', { permissions: ['orders'] }));

  // admin has full access to orders, products, inventory, coupons
  assert.equal((await api('/staff/orders', { token: adminToken })).status, 200);
  assert.equal((await api('/staff/products', { token: adminToken })).status, 200);
  assert.equal((await api('/staff/inventory', { token: adminToken })).status, 200);
  assert.equal((await api('/staff/coupons', { token: adminToken })).status, 200);

  // restricted admin with only 'orders' permission can access orders, blocked from out-of-scope routes
  assert.equal((await api('/staff/orders', { token: restrictedAdmin })).status, 200);
  assert.equal((await api('/staff/products', { token: restrictedAdmin })).status, 403);
  assert.equal((await api('/staff/settings', { token: restrictedAdmin })).status, 403);
  assert.equal((await api('/staff/team', { token: restrictedAdmin })).status, 403);
  assert.equal((await api('/staff/marketing/campaigns', { token: restrictedAdmin })).status, 403);
  assert.equal((await api('/staff/team', { token: customerToken })).status, 403);
  assert.equal((await api('/staff/analytics/admin', { token: customerToken })).status, 403);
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


