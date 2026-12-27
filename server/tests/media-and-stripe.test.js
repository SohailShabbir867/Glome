import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import Stripe from 'stripe';
import { startApp, stopApp, api, makeUser, loginAs, makeProduct, address, Product } from './helpers.js';
import { orderConfirmationEmail } from '../src/services/email/templates.js';
import { updateSettings } from '../src/services/settings.service.js';
import { env } from '../src/config/env.js';
import { Order } from '../src/models/Order.model.js';
import { storeImage, photoFor } from '../src/services/media.service.js';
import { startCheckout, cardEnabled } from '../src/services/stripe.service.js';
import { changeStatus, markPaid, refundOrder } from '../src/services/order.service.js';

// Use a disposable database, synthetic signatures and a local session stub. No provider requests.
before(async () => {
  await startApp();
  env.STRIPE_MODE = 'test';
  env.STRIPE_SECRET_KEY = 'sk_test_' + randomUUID();
  env.STRIPE_WEBHOOK_SECRET = 'whsec_' + randomUUID();
});
after(stopApp);

test('WebP files round trip through MongoDB with metadata, thumbnails and strict URLs', async () => {
  const source = await sharp({ create: { width: 900, height: 750, channels: 3, background: '#d19955' } }).png().toBuffer();
  const row = await storeImage(source);
  assert.notEqual(row.url, row.thumbnail);
  const res = await api(row.url.replace('/api/v1', ''), { raw: true });
  assert.equal(res.headers.get('content-type'), 'image/webp');
  assert.match(res.headers.get('cache-control'), /immutable/);
  const info = await sharp(Buffer.from(await res.arrayBuffer())).metadata();
  assert.equal(info.width, 900);
  assert.equal(info.format, 'webp');
  assert.equal((await api('/media/unknown.webp')).status, 404);
  await assert.rejects(storeImage(Buffer.from('not an image')), /readable/);
  const item = await makeProduct({ images: [{ url: 'shared' }, { ...row, color: 'Black' }] });
  assert.equal(photoFor(item.images, 'Black'), row.url);
  assert.equal(photoFor(item.images, 'Brown'), 'shared');
});

async function checkout() {
  const buyer = await makeUser();
  const token = await loginAs(buyer);
  const product = await makeProduct();
  const line = { productId: product.id, variantId: product.variants[0].id, quantity: 1 };
  const response = await api('/orders', { token, method: 'POST', body: { items: [line], address, paymentMethod: 'card' } });
  assert.equal(response.status, 201, JSON.stringify(response.message));
  const id = response.data._id;
  const session = { id: 'cs_test_' + id, status: 'open', url: 'https://checkout.stripe.com/c/pay/test' };
  const provider = { checkout: { sessions: {
    create: async (params, opts) => {
      assert.equal(opts.idempotencyKey, 'glome-' + id);
      assert.equal(params.line_items[0].price_data.unit_amount, 10000);
      Object.assign(session, { metadata: params.metadata, mode: params.mode, client_reference_id: params.client_reference_id,
        amount_total: params.line_items[0].price_data.unit_amount, currency: params.line_items[0].price_data.currency });
      return session;
    },
    retrieve: async () => session,
  } } };
  await assert.rejects(startCheckout(product._id, id, provider), /not found/);
  assert.equal((await startCheckout(buyer._id, id, provider)).url, session.url);
  assert.equal((await startCheckout(buyer._id, id, provider)).url, session.url);
  return { session, id, product };
}

// Exercise the actual HTTP raw-body middleware with locally signed Stripe test payloads.
function webhook(type, object, valid = true) {
  const body = { id: 'evt_' + randomUUID(), type, livemode: false, data: { object } };
  const signature = new Stripe(env.STRIPE_SECRET_KEY).webhooks.generateTestHeaderString({
    secret: valid ? env.STRIPE_WEBHOOK_SECRET : 'wrong', payload: JSON.stringify(body),
  });
  return api('/stripe/webhook', { method: 'POST', body, headers: { 'stripe-signature': signature } });
}

test('only an exact signed checkout can pay an order, and only a verified refund can reverse it', async () => {
  assert.equal(cardEnabled('USD'), true);
  assert.equal(cardEnabled('JPY'), false);
  const { id, session } = await checkout();
  await assert.rejects(markPaid(id), /Stripe/);
  await assert.rejects(changeStatus(id, { status: 'confirmed' }), /Stripe/);
  const paid = { ...session, payment_status: 'paid', status: 'complete', payment_intent: 'pi_' + id };
  const type = 'checkout.session.completed';
  assert.equal((await webhook(type, paid, false)).status, 400);
  assert.equal((await webhook(type, { ...paid, amount_total: 1 })).status, 409);
  assert.equal((await Order.findById(id)).payment.status, 'pending');
  for (let i = 0; i < 2; i++) assert.equal((await webhook(type, paid)).status, 200);
  assert.equal((await Order.findById(id)).payment.status, 'paid');
  await assert.rejects(refundOrder(id), /Stripe/);
  await assert.rejects(changeStatus(id, { status: 'cancelled', cancelReason: 'test' }), /Stripe/);
  const refund = { id: 're_test', status: 'succeeded', payment_intent: paid.payment_intent, amount: 10000, currency: 'usd' };
  assert.equal((await webhook('refund.updated', refund)).status, 200);
  assert.equal((await Order.findById(id)).payment.status, 'refunded');
});

test('duplicate expirations restore inventory once and do not revive a paid checkout', async () => {
  const { session, id, product } = await checkout();
  assert.equal((await Product.findById(product.id)).variants[0].stock, 9);
  for (let i = 0; i < 2; i++) {
    const result = await webhook('checkout.session.expired', { ...session, status: 'expired' });
    assert.equal(result.status, 200);
  }
  const order = await Order.findById(id);
  assert.equal(order.status, 'cancelled');
  assert.equal(order.payment.status, 'failed');
  assert.equal((await Product.findById(product.id)).variants[0].stock, 10);
});


// A demo flag takes precedence over credentials and over previously configured bank details.
test('demo checkout never publishes bank information or accepts requests for money', async (t) => {
  const before = await api('/settings/public');
  assert.deepEqual(before.data.paymentMethods, ['cod', 'card']);
  assert.equal(before.data.bankDetails, null);
  await assert.rejects(updateSettings({ bankDetails: { enabled: true } }), /verified bank/);
  const token = await loginAs(await makeUser());
  const product = await makeProduct();
  const items = [{ productId: product.id, variantId: product.variants[0].id, quantity: 1 }];
  t.after(() => updateSettings({ store: { demo: false }, bankDetails: { enabled: false } }));
  await updateSettings({ store: { demo: true }, bankDetails: {
    enabled: true, bankName: 'Example Bank', accountTitle: 'Demo', accountNumber: 'TEST-ONLY',
  } });
  const settings = await api('/settings/public');
  assert.equal(settings.data.store.demo, true);
  assert.deepEqual(settings.data.paymentMethods, ['cod']);
  assert.equal(settings.data.bankDetails, null);
  for (const paymentMethod of ['bank_transfer', 'card']) {
    const response = await api('/orders', { token, method: 'POST', body: { items, address, paymentMethod } });
    assert.equal(response.status, 400);
  }
  assert.equal((await Product.findById(product.id)).variants[0].stock, 10);
  const sample = await api('/orders', { token, method: 'POST', body: { items, address, paymentMethod: 'cod' } });
  assert.equal(sample.status, 201);
  assert.equal(sample.data.isDemo, true);
});


// Email must not reintroduce a sample account or treat a pending Stripe order as paid.
test('order emails show only configured payment instructions and escape bank fields', () => {
  const order = { orderNumber: 'TEST', items: [], shippingAddress: address, payment: { method: 'bank_transfer' } };
  const bank = { enabled: true, bankName: 'Sample & Co', accountNumber: 'TEST-ONLY', instructions: '<verify>' };
  const render = (bankDetails) => orderConfirmationEmail({ order, name: 'Buyer', currency: 'USD', bankDetails }).html;
  assert.match(render(bank), /Sample &amp; Co/);
  assert.match(render(bank), /&lt;verify&gt;/);
  assert.match(render(bank), /TEST-ONLY/);
  assert.doesNotMatch(render({ ...bank, enabled: false }), /TEST-ONLY/);
  order.payment.method = 'card';
  assert.match(render(bank), /Stripe/);
  assert.doesNotMatch(render(bank), /TEST-ONLY/);
  order.isDemo = true;
  assert.match(render(bank), /No payment is due/);
});
