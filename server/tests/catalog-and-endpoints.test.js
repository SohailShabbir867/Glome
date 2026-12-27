import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { startApp, stopApp, api, makeUser, makeProduct, loginAs, address, User, Category } from './helpers.js';

before(startApp);
after(stopApp);

test('public products, categories, facets, and sale filtering work cleanly', async () => {
  const cat = await Category.create({ name: 'Running Sneakers' });
  const regular = await makeProduct({
    name: 'Classic Runner',
    category: cat._id,
    price: 120,
    discountPercent: 0,
    audience: 'men',
  });
  const onSale = await makeProduct({
    name: 'Sale Sprinter',
    category: cat._id,
    price: 200,
    discountPercent: 25,
    audience: 'women',
  });

  const catRes = await api('/categories');
  assert.equal(catRes.status, 200);
  const foundCat = catRes.data.find((c) => c._id === cat._id.toString());
  assert.ok(foundCat);
  assert.equal(foundCat.productCount, 2);

  const listRes = await api('/products');
  assert.equal(listRes.status, 200);
  assert.ok(listRes.data.length >= 2);
  assert.equal(listRes.data[0].costPrice, undefined, 'costPrice must never be exposed publicly');

  const saleRes = await api('/products?onSale=true');
  assert.equal(saleRes.status, 200);
  assert.ok(saleRes.data.some((p) => p._id === onSale._id.toString()));
  assert.equal(saleRes.data.some((p) => p._id === regular._id.toString()), false);
  const saleItem = saleRes.data.find((p) => p._id === onSale._id.toString());
  assert.equal(saleItem.finalPrice, 150);
  assert.equal(saleItem.onSale, true);

  const facetsRes = await api('/products/facets');
  assert.equal(facetsRes.status, 200);
  assert.ok(Array.isArray(facetsRes.data.brands));
  assert.ok(Array.isArray(facetsRes.data.sizes));
  assert.ok(Array.isArray(facetsRes.data.colors));

  const detailRes = await api(`/products/${onSale.slug}`);
  assert.equal(detailRes.status, 200);
  assert.equal(detailRes.data.finalPrice, 150);
  assert.equal(detailRes.data.inStock, true);

  const relatedRes = await api(`/products/${onSale.slug}/related`);
  assert.equal(relatedRes.status, 200);
  assert.ok(relatedRes.data.some((p) => p._id === regular._id.toString()));
});

test('cart persistence, merge, order quote, and guest/auth coupon validation work', async () => {
  const buyer = await makeUser('customer');
  const token = await loginAs(buyer);
  const product = await makeProduct({ price: 100, discountPercent: 10 }); // unit price = 90
  const variantId = product.variants[0]._id.toString();

  // Save cart
  const saveRes = await api('/account/cart', {
    token,
    method: 'PUT',
    body: { items: [{ product: product._id.toString(), variantId, quantity: 1 }] },
  });
  assert.equal(saveRes.status, 200);
  assert.equal(saveRes.data.length, 1);
  assert.equal(saveRes.data[0].price, 90);

  // Merge guest cart
  const mergeRes = await api('/account/cart/merge', {
    token,
    method: 'POST',
    body: { items: [{ product: product._id.toString(), variantId, quantity: 2 }] },
  });
  assert.equal(mergeRes.status, 200);
  assert.equal(mergeRes.data[0].quantity, 3);

  // Guest coupon validation (unauthenticated optionalAuth must not 500)
  const guestValid = await api('/coupons/validate', {
    method: 'POST',
    body: { code: 'WELCOME10', items: [{ productId: product._id.toString(), variantId, quantity: 1 }] },
  });
  assert.equal(guestValid.status, 200);
  assert.equal(guestValid.data.valid, true);
  assert.equal(guestValid.data.discount, 9);

  // Guest invalid coupon returns valid: false cleanly
  const guestInvalid = await api('/coupons/validate', {
    method: 'POST',
    body: { code: 'NOPE99', items: [{ productId: product._id.toString(), variantId, quantity: 1 }] },
  });
  assert.equal(guestInvalid.status, 200);
  assert.equal(guestInvalid.data.valid, false);

  // Authenticated quote
  const quoteRes = await api('/orders/quote', {
    token,
    method: 'POST',
    body: { items: [{ productId: product._id.toString(), variantId, quantity: 2 }], couponCode: 'WELCOME10' },
  });
  assert.equal(quoteRes.status, 200);
  assert.equal(quoteRes.data.subtotal, 180);
  assert.equal(quoteRes.data.discount, 18);
  assert.equal(quoteRes.data.total, 162);
});

test('admin product markdown discount updates, low-stock filter, inventory, coupons CRUD, and analytics', async () => {
  const admin = await makeUser('admin', { email: 'shabbirsohail33@gmail.com' });
  const adminToken = await loginAs(admin);
  const buyer = await makeUser('customer');
  const buyerToken = await loginAs(buyer);

  const lowProd = await makeProduct({
    name: 'Low Stock Loafer',
    price: 150,
    lowStockThreshold: 5,
    variants: [{ sku: 'LOW-42', size: '42', color: { name: 'Tan', hex: '#c19a6b' }, stock: 2 }],
  });
  const plentyProd = await makeProduct({
    name: 'Plenty Boot',
    price: 200,
    lowStockThreshold: 5,
    variants: [{ sku: 'PLN-42', size: '42', color: { name: 'Black', hex: '#000000' }, stock: 20 }],
  });

  // 1. Markdown discount update via PUT /staff/products/:id
  const markdownRes = await api(`/staff/products/${plentyProd._id}`, {
    token: adminToken,
    method: 'PUT',
    body: { discountPercent: 20 },
  });
  assert.equal(markdownRes.status, 200);
  assert.equal(markdownRes.data.discountPercent, 20);
  assert.equal(markdownRes.data.finalPrice, 160);

  // Verify storefront reflects markdown
  const pubRes = await api(`/products/${plentyProd.slug}`);
  assert.equal(pubRes.status, 200);
  assert.equal(pubRes.data.finalPrice, 160);
  assert.equal(pubRes.data.onSale, true);

  // 2. Staff lowStock filter & computed fields on lean queries
  const lowListRes = await api('/staff/products?lowStock=true', { token: adminToken });
  assert.equal(lowListRes.status, 200);
  assert.ok(lowListRes.data.some((p) => p._id === lowProd._id.toString()));
  assert.equal(lowListRes.data.some((p) => p._id === plentyProd._id.toString()), false);

  const invRes = await api('/staff/inventory?lowOnly=true', { token: adminToken });
  assert.equal(invRes.status, 200);
  assert.ok(invRes.data.some((r) => r.sku === 'LOW-42' && r.isLow === true));

  // 3. Coupons CRUD (list, create, update, delete)
  const createCoupon = await api('/staff/coupons', {
    token: adminToken,
    method: 'POST',
    body: { code: 'SPRING25', type: 'percent', value: 25, minOrderAmount: 50 },
  });
  assert.equal(createCoupon.status, 201);
  const couponId = createCoupon.data._id;

  const listCoupons = await api('/staff/coupons', { token: adminToken });
  assert.equal(listCoupons.status, 200);
  assert.ok(listCoupons.data.some((c) => c.code === 'SPRING25'));

  const updateCoupon = await api(`/staff/coupons/${couponId}`, {
    token: adminToken,
    method: 'PUT',
    body: { value: 30, isActive: false },
  });
  assert.equal(updateCoupon.status, 200);
  assert.equal(updateCoupon.data.value, 30);
  assert.equal(updateCoupon.data.isActive, false);

  const deleteCoupon = await api(`/staff/coupons/${couponId}`, {
    token: adminToken,
    method: 'DELETE',
  });
  assert.equal(deleteCoupon.status, 200);

  // 4. Place an order and check customer regex-safe order search + admin analytics
  const orderRes = await api('/orders', {
    token: buyerToken,
    method: 'POST',
    body: {
      items: [{ productId: plentyProd._id.toString(), variantId: plentyProd.variants[0]._id.toString(), quantity: 1 }],
      address,
    },
  });
  assert.equal(orderRes.status, 201);

  const regexSafeSearch = await api('/orders/mine?q=Plenty[', { token: buyerToken });
  assert.equal(regexSafeSearch.status, 200);

  const analyticsRes = await api('/staff/analytics/admin?range=30d', { token: adminToken });
  assert.equal(analyticsRes.status, 200);
  assert.ok(analyticsRes.data.overview.kpis.revenue.value >= 160);
  assert.ok(analyticsRes.data.inventory.products >= 2);
  assert.ok(analyticsRes.data.offers.discountedProducts >= 1);
});

test('forgot-password and reset-password flow works for admin account and clears lockout', async () => {
  const email = 'shabbirsohail33@gmail.com';
  let admin = await User.findOne({ email });
  if (!admin) {
    admin = await makeUser('super_admin', { email });
  }

  // Simulate 5 failed logins (lockout)
  for (let i = 0; i < 5; i += 1) {
    const fail = await api('/auth/login', {
      method: 'POST',
      body: { email, password: 'WrongPassword99' },
    });
    assert.equal(fail.status, 401);
  }

  const forgotRes = await api('/auth/forgot-password', {
    method: 'POST',
    body: { email },
  });
  assert.equal(forgotRes.status, 200);

  const raw = crypto.randomBytes(32).toString('hex');
  await User.updateOne(
    { _id: admin._id },
    {
      passwordResetToken: crypto.createHash('sha256').update(raw).digest('hex'),
      passwordResetExpires: new Date(Date.now() + 60000),
    },
  );

  const verifyTokenRes = await api(`/auth/reset-password/${raw}`);
  assert.equal(verifyTokenRes.status, 200);
  assert.equal(verifyTokenRes.data.valid, true);

  const resetRes = await api('/auth/reset-password', {
    method: 'POST',
    body: { token: raw, password: 'NewAdminPass123' },
  });
  assert.equal(resetRes.status, 200);

  // Immediately log in with new password (lockout cleared)
  const loginRes = await api('/auth/login', {
    method: 'POST',
    body: { email, password: 'NewAdminPass123' },
  });
  assert.equal(loginRes.status, 200);
  assert.ok(loginRes.data.accessToken);
});

// Regression: category updates must not create cycles, missing parents, or third levels.
test('category updates preserve the supported two-level tree', async () => {
  const admin = await loginAs(await makeUser('admin'));
  const root = await Category.create({ name: 'Tree Root' });
  const child = await Category.create({ name: 'Tree Child', parent: root._id });
  const other = await Category.create({ name: 'Tree Other' });
  const update = (id, parent) => api(`/staff/categories/${id}`, { method: 'PUT', token: admin, body: { parent } });
  assert.equal((await update(root._id, child._id.toString())).status, 400);
  assert.equal((await update(other._id, child._id.toString())).status, 400);
  assert.equal((await update(other._id, '000000000000000000000001')).status, 400);
  assert.equal((await update(other._id, root._id.toString())).status, 200);
});

// Regression for mismatched options appearing in filtered shoe listings.
test('stock filters match one variant and parent categories inherit a product photo', async () => {
  const parent = await Category.create({ name: 'Walking' });
  const child = await Category.create({ name: 'Trail', parent: parent._id });
  const item = await makeProduct({ category: child._id, variants: [
    { sku: 'TRAIL-40', size: '40', color: { name: 'Ivory' }, stock: 1 },
    { sku: 'TRAIL-41', size: '41', color: { name: 'Forest' }, stock: 2, priceOverride: 130 },
    { sku: 'TRAIL-41-I', size: '41', color: { name: 'Ivory' }, stock: 0 },
  ] });
  const categories = await api('/categories');
  const group = categories.data.find((c) => c.slug === parent.slug);
  assert.equal(group.previewImage, item.images[0].url);
  assert.equal(group.productCount, 1);
  const query = '/products?category=walking&inStock=true&';
  assert.equal((await api(query + 'size=40&color=Forest')).data.length, 0);
  assert.equal((await api(query + 'size=41&color=Ivory')).data.length, 0);
  const result = await api(query + 'size=41&color=Forest');
  assert.equal(result.data.length, 1);
  assert.equal(result.data[0].variants[1].priceOverride, 130);
  assert.equal(result.data[0].variants[1].stock, undefined);
  assert.equal(result.data[0].variants[2].inStock, false);
});

// Exercise catalogue navigation, wishlist fetches and sale ordering on the public API.
test('shirt searches, saved ids and paginated discount tiers stay distinct', async () => {
  const category = await Category.create({ name: 'Summer tops' });
  const shirt = await makeProduct({ name: 'Linen Shirt', category: category._id, discountPercent: 25 });
  const tee = await makeProduct({ name: 'Cotton T-Shirt', category: category._id, discountPercent: 30 });
  const base = '/products?category=' + category.slug;
  for (const [filter, expected] of [
    ['q=shirt', shirt], ['q=t-shirt', tee], ['saleTier=medium', shirt], ['saleTier=major', tee],
    ['limit=1&sort=discount&page=2', shirt], ['ids=' + tee._id, tee],
  ]) {
    const result = await api(base + '&' + filter);
    assert.deepEqual(result.data.map((p) => p._id), [expected._id.toString()], filter);
  }
  assert.equal((await api('/products?ids=invalid')).status, 400);
});

// A saved product should expose the same variant and pricing fields as a public card.
test('account wishlists keep availability public and saved items private', async () => {
  const buyer = await makeUser('customer');
  const token = await loginAs(buyer);
  const other = await loginAs(await makeUser('customer'));
  const item = await makeProduct({ price: 60, discountPercent: 10 });
  await api('/account/wishlist/' + item._id, { method: 'POST', token });
  const { data } = await api('/account/wishlist', { token });
  assert.equal(data.length, 1);
  assert.equal(data[0].finalPrice, 54);
  assert.equal(data[0].variants[0].inStock, true);
  assert.equal(data[0].variants[0].sku, undefined);
  assert.equal(data[0].variants[0].stock, undefined);
  assert.deepEqual((await api('/account/wishlist', { token: other })).data, []);
});
