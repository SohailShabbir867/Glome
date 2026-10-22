import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, stopApp, api, makeUser, makeProduct, loginAs, User, Category } from './helpers.js';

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
