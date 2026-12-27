import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, stopApp, api, makeUser, makeProduct, loginAs, address, Product, User, mongoose } from './helpers.js';
import { Coupon } from '../src/models/Coupon.model.js';
import { releaseCoupon } from '../src/services/coupon.service.js';
import { Exchange } from '../src/models/Exchange.model.js';
import { updateExchange } from '../src/services/community.service.js';
import { Order } from '../src/models/Order.model.js';

import { updateSettings } from '../src/services/settings.service.js';
import { StockMovement } from '../src/models/StockMovement.model.js';

// Bank-transfer tests must supply their own isolated, explicitly enabled fixture.
before(async () => {
  await startApp();
  await updateSettings({ bankDetails: { enabled: true, bankName: 'Example Bank', accountTitle: 'Test shop', accountNumber: 'TEST-ONLY' } });
});
after(stopApp);

const line = (product, variantIndex = 0, quantity = 1) => ({
  productId: product._id.toString(),
  variantId: product.variants[variantIndex]._id.toString(),
  quantity,
});

const stockOf = async (product, variantIndex = 0) =>
  (await Product.findById(product._id)).variants[variantIndex].stock;

test('prices come from the server, not from the request', async () => {
  const buyer = await makeUser();
  const token = await loginAs(buyer);
  const product = await makeProduct({ price: 100, discountPercent: 10 });

  const res = await api('/orders', {
    token,
    method: 'POST',
    body: { items: [{ ...line(product, 0, 2), price: 1 }], paymentMethod: 'cod', address },
  });
  assert.equal(res.status, 201);
  assert.equal(res.data.items[0].price, 90);
  assert.equal(res.data.subtotal, 180);
  assert.equal(res.data.shippingFee, 0, 'over the free shipping threshold');
  assert.equal(res.data.total, 180);
  assert.equal(await stockOf(product, 0), 8);
});

test('shipping fee applies under the free-shipping threshold', async () => {
  const buyer = await makeUser();
  const token = await loginAs(buyer);
  const product = await makeProduct({ price: 20 });
  const res = await api('/orders', { token, method: 'POST', body: { items: [line(product)], address } });
  assert.equal(res.data.shippingFee, 5);
  assert.equal(res.data.total, 25);
});

test('coupons reduce the total and cannot be reused beyond their per-user limit', async () => {
  const buyer = await makeUser();
  const token = await loginAs(buyer);
  const product = await makeProduct({ price: 100 });

  const first = await api('/orders', { token, method: 'POST', body: { items: [line(product)], couponCode: 'welcome10', address } });
  assert.equal(first.status, 201);
  assert.equal(first.data.discount, 10);
  assert.equal(first.data.total, 90);

  const second = await api('/orders', { token, method: 'POST', body: { items: [line(product)], couponCode: 'WELCOME10', address } });
  assert.equal(second.status, 400);
  assert.match(second.message, /already used/i);
  // The failed attempt must not leave stock reserved.
  assert.equal(await stockOf(product, 0), 9);
});

test('the last unit can only be bought once, even with simultaneous checkouts', async () => {
  const product = await makeProduct(); // variant 1 has stock 1
  const buyers = await Promise.all([makeUser(), makeUser(), makeUser(), makeUser()]);
  const tokens = await Promise.all(buyers.map((b) => loginAs(b)));

  const results = await Promise.all(
    tokens.map((token) => api('/orders', { token, method: 'POST', body: { items: [line(product, 1)], address } })),
  );
  const ok = results.filter((r) => r.status === 201).length;
  assert.equal(ok, 1, 'exactly one order succeeds');
  assert.equal(results.filter((r) => r.status === 409).length, 3);
  assert.equal(await stockOf(product, 1), 0, 'stock never goes negative');
});

test('a multi-item order that fails midway puts every reserved unit back', async () => {
  const buyer = await makeUser();
  const token = await loginAs(buyer);
  const plenty = await makeProduct();
  const scarce = await makeProduct();
  await Product.updateOne({ _id: scarce._id, 'variants._id': scarce.variants[0]._id }, { $set: { 'variants.$.stock': 0 } });

  const res = await api('/orders', { token, method: 'POST', body: { items: [line(plenty, 0, 3), line(scarce, 0, 1)], address } });
  assert.equal(res.status, 409);
  assert.equal(await stockOf(plenty, 0), 10, 'first item was not left reserved');
});

test('customers only see their own orders', async () => {
  const a = await makeUser();
  const b = await makeUser();
  const [ta, tb] = await Promise.all([loginAs(a), loginAs(b)]);
  const product = await makeProduct();
  const order = await api('/orders', { token: ta, method: 'POST', body: { items: [line(product)], address } });

  assert.equal((await api(`/orders/mine/${order.data._id}`, { token: ta })).status, 200);
  assert.equal((await api(`/orders/mine/${order.data._id}`, { token: tb })).status, 404);
  assert.equal((await api('/orders/mine', { token: tb })).data.length, 0);
});

test('order status follows the allowed flow and cancelling restores stock', async () => {
  const buyer = await makeUser();
  const staff = await makeUser('admin');
  const [tb, ts] = await Promise.all([loginAs(buyer), loginAs(staff)]);
  const product = await makeProduct();
  const order = await api('/orders', { token: tb, method: 'POST', body: { items: [line(product, 0, 3)], address } });
  const id = order.data._id;
  assert.equal(await stockOf(product, 0), 7);

  const skip = await api(`/staff/orders/${id}/status`, { token: ts, method: 'POST', body: { status: 'delivered' } });
  assert.equal(skip.status, 400);

  assert.equal((await api(`/staff/orders/${id}/status`, { token: ts, method: 'POST', body: { status: 'confirmed' } })).status, 200);
  assert.equal((await api(`/staff/orders/${id}/status`, { token: ts, method: 'POST', body: { status: 'processing' } })).status, 200);

  const noTracking = await api(`/staff/orders/${id}/status`, { token: ts, method: 'POST', body: { status: 'shipped' } });
  assert.equal(noTracking.status, 400);

  const noReason = await api(`/staff/orders/${id}/status`, { token: ts, method: 'POST', body: { status: 'cancelled' } });
  assert.equal(noReason.status, 400);

  const cancelled = await api(`/staff/orders/${id}/status`, {
    token: ts, method: 'POST', body: { status: 'cancelled', cancelReason: 'Customer request' },
  });
  assert.equal(cancelled.status, 200);
  assert.equal(await stockOf(product, 0), 10, 'units went back on the shelf');

  const again = await api(`/staff/orders/${id}/status`, { token: ts, method: 'POST', body: { status: 'confirmed' } });
  assert.equal(again.status, 400, 'cancelled orders are final');
});

test('delivering a cash-on-delivery order marks it paid; customers can cancel only early', async () => {
  const buyer = await makeUser();
  const admin = await makeUser('admin');
  const [tb, ts] = await Promise.all([loginAs(buyer), loginAs(admin)]);
  const product = await makeProduct();
  const order = await api('/orders', { token: tb, method: 'POST', body: { items: [line(product)], address } });
  const id = order.data._id;

  const step = (status, extra = {}) => api(`/staff/orders/${id}/status`, { token: ts, method: 'POST', body: { status, ...extra } });
  await step('confirmed');
  await step('processing');

  const tooLate = await api(`/orders/mine/${id}/cancel`, { token: tb, method: 'POST', body: {} });
  assert.equal(tooLate.status, 400);

  assert.equal((await step('shipped', { tracking: { courier: 'TCS', trackingNumber: 'TCS123' } })).status, 200);
  const delivered = await step('delivered');
  assert.equal(delivered.data.payment.status, 'paid');
  assert.ok(delivered.data.tracking.deliveredAt);
});

test('card payments are refused when no payment provider is configured', async () => {
  const buyer = await makeUser();
  const token = await loginAs(buyer);
  const product = await makeProduct();
  const res = await api('/orders', { token, method: 'POST', body: { items: [line(product)], paymentMethod: 'card', address } });
  assert.equal(res.status, 400);
});

test('invalid ids and malformed input are rejected cleanly', async () => {
  const buyer = await makeUser();
  const token = await loginAs(buyer);
  assert.equal((await api('/orders/mine/not-an-id', { token })).status, 400);
  const bogus = new mongoose.Types.ObjectId().toString();
  const res = await api('/orders', { token, method: 'POST', body: { items: [{ productId: bogus, variantId: bogus, quantity: 1 }], address } });
  assert.equal(res.status, 400);
  const injection = await api('/auth/login', { method: 'POST', body: { email: { $gt: '' }, password: { $gt: '' } } });
  assert.equal(injection.status, 400, 'NoSQL operators are not accepted as credentials');
});

test('admin accounts cannot place orders and customer orders are assigned to admins in round-robin', async () => {
  const product = await makeProduct();

  // 1. Admin members get 403
  for (const staffRole of ['admin', 'super_admin']) {
    const staffUser = await makeUser(staffRole);
    const staffToken = await loginAs(staffUser);
    const res = await api('/orders', {
      token: staffToken,
      method: 'POST',
      body: { items: [line(product)], address },
    });
    assert.equal(res.status, 403, `${staffRole} should not be allowed to place orders`);
    assert.match(res.message, /admin accounts.*cannot place/i);
  }

  // 2. Round-robin assignment across active admins
  await makeUser('admin');
  await makeUser('admin');

  const prodForAssign = await makeProduct({
    variants: [
      { sku: 'RR-1', size: '42', color: { name: 'Black', hex: '#000000' }, stock: 50 },
    ],
  });

  const activeAdmins = await User.find({ role: { $in: ['admin', 'super_admin'] }, status: 'active' }).sort({ _id: 1 });
  const count = activeAdmins.length;

  const orders = [];
  for (let i = 0; i <= count; i += 1) {
    const buyer = await makeUser('customer');
    const bToken = await loginAs(buyer);
    const res = await api('/orders', { token: bToken, method: 'POST', body: { items: [line(prodForAssign, 0, 1)], address } });
    assert.equal(res.status, 201);
    // Customer response does not expose assignedTo (SRV-004); inspect the order document in the database
    const dbOrder = await Order.findById(res.data._id);
    orders.push(dbOrder);
  }

  // Check that every consecutive order has a different assigned admin
  for (let i = 0; i < count; i += 1) {
    assert.ok(orders[i].assignedTo, `order ${i} must have assignedTo`);
    assert.notEqual(orders[i].assignedTo.toString(), orders[i + 1].assignedTo.toString(), `consecutive orders ${i} and ${i + 1} must rotate`);
  }
  // Check that cycle repeats after `count` orders
  assert.equal(orders[0].assignedTo.toString(), orders[count].assignedTo.toString(), `order ${count} must cycle back to admin for order 0`);
});

test('markPaid and refund require admin role (SRV-005)', async () => {
  const buyer = await makeUser();
  const token = await loginAs(buyer);
  const customer2 = await makeUser('customer');
  const customer2Token = await loginAs(customer2);
  const adminManager = await makeUser('admin');
  const managerToken = await loginAs(adminManager);
  const product = await makeProduct();

  // Create an order
  const orderRes = await api('/orders', {
    token,
    method: 'POST',
    body: { items: [line(product)], paymentMethod: 'bank_transfer', address },
  });
  assert.equal(orderRes.status, 201);
  const orderId = orderRes.data._id;

  // 1. Customer is forbidden from marking payment (403)
  const forbiddenPaidRes = await api(`/staff/orders/${orderId}/paid`, {
    token: customer2Token,
    method: 'POST',
    body: { reference: 'TXN-FAKE-1' },
  });
  assert.equal(forbiddenPaidRes.status, 403);

  // 2. Customer is forbidden from issuing refund (403)
  const forbiddenRefundRes = await api(`/staff/orders/${orderId}/refund`, {
    token: customer2Token,
    method: 'POST',
    body: { amount: 10, reason: 'unauthorized refund' },
  });
  assert.equal(forbiddenRefundRes.status, 403);

  // 3. Sales manager can mark payment as paid (200)
  const paidRes = await api(`/staff/orders/${orderId}/paid`, {
    token: managerToken,
    method: 'POST',
    body: { reference: 'TXN-998877' },
  });
  assert.equal(paidRes.status, 200);
  assert.equal(paidRes.data.payment.status, 'paid');
  assert.equal(paidRes.data.payment.reference, 'TXN-998877');

  // 4. Marking an already paid order returns 400
  const repeatRes = await api(`/staff/orders/${orderId}/paid`, {
    token: managerToken,
    method: 'POST',
    body: { reference: 'TXN-998877-again' },
  });
  assert.equal(repeatRes.status, 400);
  assert.match(repeatRes.message, /already marked as paid/i);

  // 5. Sales manager can refund the paid order (200)
  const refundRes = await api(`/staff/orders/${orderId}/refund`, {
    token: managerToken,
    method: 'POST',
    body: { amount: 20, reason: 'Customer return approved' },
  });
  assert.equal(refundRes.status, 200);
  assert.equal(refundRes.data.payment.status, 'refunded');
  assert.equal(refundRes.data.payment.refund.amount, 20);

  // 6. Marking a cancelled order returns 400
  const order2Res = await api('/orders', {
    token,
    method: 'POST',
    body: { items: [line(product)], paymentMethod: 'cod', address },
  });
  const order2Id = order2Res.data._id;
  await api(`/orders/mine/${order2Id}/cancel`, { token, method: 'POST' });

  const cancelPaidRes = await api(`/staff/orders/${order2Id}/paid`, {
    token: managerToken,
    method: 'POST',
    body: { reference: 'TXN-000' },
  });
  assert.equal(cancelPaidRes.status, 400);
  assert.match(cancelPaidRes.message, /Cannot mark payment/i);
});

test('coupons validate percent <= 100, date ranges, and releaseCoupon is atomic', async () => {
  const admin = await makeUser('admin');
  const adminToken = await loginAs(admin);

  // 1. Cannot create coupon with startsAt >= expiresAt
  const invalidDate = await api('/staff/coupons', {
    token: adminToken,
    method: 'POST',
    body: {
      code: 'DATE-FAIL',
      type: 'fixed',
      value: 10,
      startsAt: new Date('2026-05-10'),
      expiresAt: new Date('2026-05-01'),
    },
  });
  assert.equal(invalidDate.status, 400);

  // 2. Create valid coupon
  const valid = await api('/staff/coupons', {
    token: adminToken,
    method: 'POST',
    body: {
      code: 'TEST-PERC',
      type: 'percent',
      value: 20,
      startsAt: new Date('2026-01-01'),
      expiresAt: new Date('2026-12-31'),
    },
  });
  assert.equal(valid.status, 201);
  const couponId = valid.data._id;

  // 3. Updating with value > 100 is rejected
  const updateFail = await api(`/staff/coupons/${couponId}`, {
    token: adminToken,
    method: 'PUT',
    body: { value: 150 },
  });
  assert.equal(updateFail.status, 400);

  // 4. Updating with invalid dates is rejected
  const updateDateFail = await api(`/staff/coupons/${couponId}`, {
    token: adminToken,
    method: 'PUT',
    body: { startsAt: new Date('2027-01-01'), expiresAt: new Date('2026-01-01') },
  });
  assert.equal(updateDateFail.status, 400);

  // 5. Test atomic releaseCoupon
  const buyer = await makeUser('customer');
  await Coupon.updateOne(
    { _id: couponId },
    { $set: { usedCount: 1, usedBy: [{ user: buyer._id, at: new Date() }] } },
  );

  await releaseCoupon(couponId, buyer._id);
  const released = await Coupon.findById(couponId);
  assert.equal(released.usedCount, 0);
  assert.equal(released.usedBy.length, 0);
});

test('idempotency key prevents double orders on double-click and ensures atomicity', async () => {
  const buyer = await makeUser('customer');
  const token = await loginAs(buyer);
  const product = await makeProduct({
    variants: [{ sku: 'IDEM-1', size: '42', color: { name: 'Black', hex: '#000000' }, stock: 10 }],
  });

  const idempotencyKey = 'idem-unique-key-12345';
  const orderBody = {
    items: [line(product, 0, 1)],
    address,
    idempotencyKey,
  };

  // First submission
  const first = await api('/orders', { token, method: 'POST', body: orderBody });
  assert.equal(first.status, 201);
  const orderId = first.data._id;

  // Second submission with same idempotency key (simulating double click)
  const second = await api('/orders', { token, method: 'POST', body: orderBody });
  assert.equal(second.status, 201);
  assert.equal(second.data._id, orderId);

  // Stock should only have decreased by 1, NOT 2
  const currentStock = await stockOf(product, 0);
  assert.equal(currentStock, 9);
});

test('stock double-restore prevention: exchange received + order returned only restores ordered quantity once', async () => {
  const buyer = await makeUser('customer');
  const token = await loginAs(buyer);
  const staff = await makeUser('admin');
  const staffToken = await loginAs(staff);
  const initialStock = 20;
  const product = await makeProduct({
    variants: [{ sku: 'DBL-1', size: '42', color: { name: 'Black', hex: '#000000' }, stock: initialStock }],
  });

  // 1. Buyer orders 2 pairs
  const orderRes = await api('/orders', {
    token,
    method: 'POST',
    body: { items: [line(product, 0, 2)], paymentMethod: 'cod', address },
  });
  assert.equal(orderRes.status, 201);
  const orderId = orderRes.data._id;
  const orderItemId = orderRes.data.items[0]._id;

  assert.equal(await stockOf(product, 0), initialStock - 2); // 18

  // 2. Advance order to DELIVERED so it can be returned
  await api(`/staff/orders/${orderId}/status`, {
    token: staffToken,
    method: 'PATCH',
    body: { status: 'confirmed' },
  });
  await api(`/staff/orders/${orderId}/status`, {
    token: staffToken,
    method: 'PATCH',
    body: { status: 'processing' },
  });
  await api(`/staff/orders/${orderId}/status`, {
    token: staffToken,
    method: 'PATCH',
    body: { status: 'shipped', tracking: { courier: 'TCS', trackingNumber: 'TCS-RETURN-TEST' } },
  });
  await api(`/staff/orders/${orderId}/status`, {
    token: staffToken,
    method: 'PATCH',
    body: { status: 'delivered' },
  });

  // 3. Create exchange ticket for 1 pair and mark it RECEIVED
  const ticket = await Exchange.create({
    ticketNumber: `EX-${Date.now()}`,
    order: orderId,
    user: buyer._id,
    type: 'return',
    items: [{ orderItemId, name: orderRes.data.items[0].name, quantity: 1 }],
    reason: 'Too large',
    status: 'requested',
  });

  // Approve first, then mark received: restores 1 pair to shelf
  await updateExchange(ticket._id, { status: 'approved' }, staff);
  await updateExchange(ticket._id, { status: 'received' }, staff);
  assert.equal(await stockOf(product, 0), initialStock - 1); // 19

  // 4. Staff marks entire order as RETURNED
  const returnRes = await api(`/staff/orders/${orderId}/status`, {
    token: staffToken,
    method: 'PATCH',
    body: { status: 'returned' },
  });
  assert.equal(returnRes.status, 200);

  // Stock should now be exactly initialStock (20), NOT initialStock + 1 (21)
  assert.equal(await stockOf(product, 0), initialStock);
});

test('order lines require a valid variantId; missing or invalid variant is rejected with 400', async () => {
  const buyer = await makeUser();
  const token = await loginAs(buyer);
  const product = await makeProduct();

  // 1. Missing variantId is rejected by validator
  const missingRes = await api('/orders', {
    token,
    method: 'POST',
    body: {
      items: [{ productId: product._id.toString(), quantity: 1 }],
      address,
    },
  });
  assert.equal(missingRes.status, 400);

  // 2. Nonexistent variantId is rejected by buildLines
  const fakeRes = await api('/orders', {
    token,
    method: 'POST',
    body: {
      items: [{ productId: product._id.toString(), variantId: new mongoose.Types.ObjectId().toString(), quantity: 1 }],
      address,
    },
  });
  assert.equal(fakeRes.status, 400);
});

test('admin and super_admin can claim orders and be assigned orders', async () => {
  const buyer = await makeUser();
  const custToken = await loginAs(buyer);
  const product = await makeProduct();

  const placed = await api('/orders', {
    token: custToken,
    method: 'POST',
    body: {
      items: [line(product)],
      address,
    },
  });
  assert.equal(placed.status, 201);
  const orderId = placed.data._id;

  // Create admin and super_admin
  const sm = await makeUser('admin');
  const smToken = await loginAs(sm);
  const superAdmin = await makeUser('super_admin');
  const superToken = await loginAs(superAdmin);

  // Admin claims order
  const smClaim = await api(`/staff/orders/${orderId}/claim`, {
    token: smToken,
    method: 'POST',
  });
  assert.equal(smClaim.status, 200);
  assert.equal(smClaim.data.assignedTo, sm._id.toString());

  // Super admin reassigns order back to super admin
  const superClaim = await api(`/staff/orders/${orderId}/claim`, {
    token: superToken,
    method: 'POST',
  });
  assert.equal(superClaim.status, 200);
  assert.equal(superClaim.data.assignedTo, superAdmin._id.toString());

  // Reassign via POST /staff/orders/:id/assign by admin
  const reassignRes = await api(`/staff/orders/${orderId}/assign`, {
    token: smToken,
    method: 'POST',
    body: { assigneeId: sm._id.toString() },
  });
  assert.equal(reassignRes.status, 200);
  assert.equal(reassignRes.data.assignedTo, sm._id.toString());
});

test('parallel orders by same user with couponCode cannot exceed per-user limit in a race', async () => {
  const buyer = await makeUser();
  const token = await loginAs(buyer);
  const product = await makeProduct({
    price: 100,
    variants: [{ sku: 'CPN-RACE', size: '42', color: { name: 'Black' }, stock: 20 }],
  });

  const [res1, res2] = await Promise.all([
    api('/orders', { token, method: 'POST', body: { items: [line(product)], couponCode: 'WELCOME10', address } }),
    api('/orders', { token, method: 'POST', body: { items: [line(product)], couponCode: 'WELCOME10', address } }),
  ]);

  const successCount = [res1, res2].filter((r) => r.status === 201).length;
  const failCount = [res1, res2].filter((r) => r.status === 400 || r.status === 409).length;

  assert.equal(successCount, 1, 'Only one order can claim the coupon in parallel race');
  assert.equal(failCount, 1, 'Second parallel order is rejected for exceeding per-user limit');
});

test('return requests reject duplicate items and cap refunds with admin gate (SRV-006)', async () => {
  const buyer = await makeUser();
  const buyerToken = await loginAs(buyer);
  const restrictedAdmin = await makeUser('admin', { permissions: ['orders'] });
  const restrictedToken = await loginAs(restrictedAdmin);
  const adminManager = await makeUser('admin');
  const managerToken = await loginAs(adminManager);

  const productA = await makeProduct({ price: 100, variants: [{ sku: 'RET-A', size: '42', color: { name: 'Black' }, stock: 10 }] });
  const productB = await makeProduct({ price: 5, variants: [{ sku: 'RET-B', size: '42', color: { name: 'Brown' }, stock: 10 }] });

  // 1. Place order and pay via bank transfer
  const orderRes = await api('/orders', {
    token: buyerToken,
    method: 'POST',
    body: {
      items: [line(productA), line(productB)],
      paymentMethod: 'bank_transfer',
      address,
    },
  });
  assert.equal(orderRes.status, 201);
  const orderId = orderRes.data._id;
  const itemB = orderRes.data.items.find((i) => i.sku === 'RET-B');

  // Mark paid by manager
  await api(`/staff/orders/${orderId}/paid`, {
    token: managerToken,
    method: 'POST',
    body: { reference: 'TXN-RET' },
  });

  // Advance order to delivered
  await api(`/staff/orders/${orderId}/status`, { token: managerToken, method: 'POST', body: { status: 'confirmed' } });
  await api(`/staff/orders/${orderId}/status`, { token: managerToken, method: 'POST', body: { status: 'processing' } });
  await api(`/staff/orders/${orderId}/status`, {
    token: managerToken,
    method: 'POST',
    body: { status: 'shipped', tracking: { courier: 'TCS', trackingNumber: 'TCS123' } },
  });
  await api(`/staff/orders/${orderId}/status`, { token: managerToken, method: 'POST', body: { status: 'delivered' } });

  // 2. Submitting duplicate orderItemId lines is rejected with 400
  const dupRes = await api('/exchanges', {
    token: buyerToken,
    method: 'POST',
    body: {
      orderId,
      type: 'return',
      items: [
        { orderItemId: itemB._id, quantity: 1 },
        { orderItemId: itemB._id, quantity: 1 },
      ],
      reason: 'Wrong size received',
    },
  });
  assert.equal(dupRes.status, 400);

  // 3. Submitting valid return for item B (qty 1, price 5) succeeds
  const validRes = await api('/exchanges', {
    token: buyerToken,
    method: 'POST',
    body: {
      orderId,
      type: 'return',
      items: [{ orderItemId: itemB._id, quantity: 1 }],
      reason: 'Wrong size received',
    },
  });
  assert.equal(validRes.status, 201);
  const ticketId = validRes.data._id;

  // 4. Approve and receive return
  const approveRes = await api(`/staff/exchanges/${ticketId}`, {
    token: managerToken,
    method: 'PUT',
    body: { status: 'approved' },
  });
  assert.equal(approveRes.status, 200);

  const receiveRes = await api(`/staff/exchanges/${ticketId}`, {
    token: managerToken,
    method: 'PUT',
    body: { status: 'received' },
  });
  assert.equal(receiveRes.status, 200);

  // 5. Restricted admin without orders.refund permission cannot complete return (403)
  const forbiddenComplete = await api(`/staff/exchanges/${ticketId}`, {
    token: restrictedToken,
    method: 'PUT',
    body: { status: 'completed' },
  });
  assert.equal(forbiddenComplete.status, 403);

  // 6. Store admin completes return, refunding exactly $5 (item B price), not inflated
  const managerComplete = await api(`/staff/exchanges/${ticketId}`, {
    token: managerToken,
    method: 'PUT',
    body: { status: 'completed' },
  });
  assert.equal(managerComplete.status, 200);

  // Verify order payment state
  const updatedOrder = await api(`/staff/orders/${orderId}`, { token: managerToken });
  assert.equal(updatedOrder.data.payment.status, 'refunded');
  assert.equal(updatedOrder.data.payment.refund.amount, 5);
});

test('customer order endpoints sanitize unit cost, internal notes, assignedTo, and idempotencyKey (SRV-004)', async () => {
  const buyer = await makeUser('customer');
  const buyerToken = await loginAs(buyer);
  const manager = await makeUser('admin');
  const managerToken = await loginAs(manager);
  const product = await makeProduct({ price: 120, costPrice: 45 });

  // 1. Place order as customer
  const placedRes = await api('/orders', {
    token: buyerToken,
    method: 'POST',
    body: {
      items: [line(product, 0, 1)],
      paymentMethod: 'cod',
      address,
      idempotencyKey: `idemp-${Date.now()}`,
    },
  });
  assert.equal(placedRes.status, 201);
  const placed = placedRes.data;
  const orderId = placed._id;

  // Assert customer response has no cost, internalNote, assignedTo, or idempotencyKey
  assert.equal(placed.items[0].cost, undefined);
  assert.equal(placed.items[0].costPrice, undefined);
  assert.equal(placed.internalNote, undefined);
  assert.equal(placed.assignedTo, undefined);
  assert.equal(placed.idempotencyKey, undefined);
  assert.equal(placed.statusHistory[0].note, undefined);

  // 2. Staff writes internal note
  await api(`/staff/orders/${orderId}/note`, {
    token: managerToken,
    method: 'PUT',
    body: { internalNote: 'CONFIDENTIAL: High-value VIP customer. Special packaging.' },
  });

  // Verify staff endpoint CAN see internalNote and cost
  const staffView = await api(`/staff/orders/${orderId}`, { token: managerToken });
  assert.equal(staffView.status, 200);
  assert.equal(staffView.data.internalNote, 'CONFIDENTIAL: High-value VIP customer. Special packaging.');
  assert.equal(staffView.data.items[0].cost, 45);

  // 3. Customer fetches order list (/orders/mine)
  const listRes = await api('/orders/mine', { token: buyerToken });
  assert.equal(listRes.status, 200);
  const listed = listRes.data.find((o) => o._id === orderId);
  assert.ok(listed);
  assert.equal(listed.internalNote, undefined);
  assert.equal(listed.assignedTo, undefined);
  assert.equal(listed.idempotencyKey, undefined);
  assert.equal(listed.items[0].cost, undefined);
  assert.equal(listed.items[0].costPrice, undefined);

  // 4. Customer fetches single order detail (/orders/mine/:id)
  const detailRes = await api(`/orders/mine/${orderId}`, { token: buyerToken });
  assert.equal(detailRes.status, 200);
  const detail = detailRes.data;
  assert.equal(detail.internalNote, undefined);
  assert.equal(detail.assignedTo, undefined);
  assert.equal(detail.idempotencyKey, undefined);
  assert.equal(detail.items[0].cost, undefined);
  assert.equal(detail.items[0].costPrice, undefined);

  // 5. Customer cancels order (/orders/mine/:id/cancel)
  const cancelRes = await api(`/orders/mine/${orderId}/cancel`, {
    token: buyerToken,
    method: 'POST',
    body: { reason: 'Changed mind' },
  });
  assert.equal(cancelRes.status, 200);
  const cancelled = cancelRes.data;
  assert.equal(cancelled.internalNote, undefined);
  assert.equal(cancelled.assignedTo, undefined);
  assert.equal(cancelled.idempotencyKey, undefined);
  assert.equal(cancelled.items[0].cost, undefined);
  assert.equal(cancelled.items[0].costPrice, undefined);
});

test('order placement enforces cap on open unpaid orders (SRV-009)', async () => {
  const buyer = await makeUser();
  const token = await loginAs(buyer);
  const product = await makeProduct({ price: 10, variants: [{ sku: 'CAP-TEST', size: '42', color: { name: 'Black' }, stock: 100 }] });

  // Place 5 open unpaid COD orders (the maximum allowed)
  for (let i = 0; i < 5; i += 1) {
    const res = await api('/orders', {
      token,
      method: 'POST',
      body: { items: [line(product)], paymentMethod: 'cod', address },
    });
    assert.equal(res.status, 201, `Order ${i + 1} should succeed`);
  }

  // 6th order should be blocked
  const blockedRes = await api('/orders', {
    token,
    method: 'POST',
    body: { items: [line(product)], paymentMethod: 'cod', address },
  });
  assert.equal(blockedRes.status, 400);
  assert.ok(blockedRes.message.includes('open unpaid orders pending fulfillment'));
});








// Force simultaneous requests past the initial lookup, so the unique-index collision is exercised.
test('racing two-line checkouts restore every losing reservation and save the address once', async (t) => {
  const buyer = await makeUser();
  const token = await loginAs(buyer);
  const first = await makeProduct();
  const second = await makeProduct();
  const body = { items: [line(first), line(second)], address, idempotencyKey: 'racing-order-key', saveAddress: true };
  const original = Order.create.bind(Order);
  let unblock;
  const waiting = new Promise((resolve) => { unblock = resolve; });
  const timer = setTimeout(unblock, 5000);
  t.after(() => clearTimeout(timer));
  let arrivals = 0;
  t.mock.method(Order, 'create', async (...args) => {
    if (++arrivals === 2) unblock();
    await waiting;
    return original(...args);
  });
  const place = () => api('/orders', { token, method: 'POST', body });
  const [a, b] = await Promise.all([place(), place()]);
  assert.equal(arrivals, 2);
  assert.equal(a.status, 201);
  assert.equal(b.status, 201);
  assert.equal(a.data._id, b.data._id);
  assert.equal((await place()).data._id, a.data._id);
  assert.equal((await User.findById(buyer._id)).addresses.length, 1);
  for (const product of [first, second]) {
    assert.equal(await stockOf(product), 9);
    assert.equal(await StockMovement.countDocuments({ product: product._id, reason: 'cancellation' }), 1);
  }
});

// Validate the merged cart and the HTTP retry key before decrementing stock.
test('duplicate lines cannot evade the per-option limit and oversized retry keys fail closed', async () => {
  const token = await loginAs(await makeUser());
  const product = await makeProduct({ variants: [{ sku: 'MAX-CHECK', size: '42', color: { name: 'Black' }, stock: 80 }] });
  const result = await api('/orders', { token, method: 'POST', body: { items: [line(product, 0, 20), line(product)], address } });
  assert.equal(result.status, 400);
  const retry = await api('/orders', { token, method: 'POST', body: { items: [line(product)], address },
    headers: { 'Idempotency-Key': 'a'.repeat(101) } });
  assert.equal(retry.status, 400);
  assert.equal(await stockOf(product), 80);
});
