import test from 'node:test';
import assert from 'node:assert/strict';
import { buildQuoteRequest, createQuoteRequester } from '../src/features/checkout/quoteRequest.js';

const itemA = {
  id: 'prod-1',
  productId: 'prod-1',
  variantId: 'var-1',
  name: 'Retro Runner',
  quantity: 1,
};

test('deduplicates identical quote calls across cart rehydration and user object churn', async () => {
  let calls = 0;
  const requester = createQuoteRequester(async (payload) => {
    calls += 1;
    return {
      data: {
        data: {
          subtotal: 80,
          discount: 0,
          shippingFee: 0,
          tax: 0,
          total: 80,
          coupon: null,
          itemsCount: payload.items.length,
        },
      },
    };
  });

  const first = await requester.request({
    cartItems: [itemA],
    couponCode: '',
    userKey: 'user-1',
  });
  assert.equal(first.status, 'ok');
  assert.equal(calls, 1);

  // Simulate GET /account/cart replaceItems returning new array/object references with identical quote fields.
  const second = await requester.request({
    cartItems: [{ ...itemA, price: 80, image: '/img/shoe.jpg' }],
    couponCode: '',
    userKey: 'user-1',
  });
  assert.equal(second.status, 'deduplicated');
  assert.equal(calls, 1);
});

test('joins concurrent identical in-flight requests and canonicalized coupon codes', async () => {
  let calls = 0;
  let resolveRequest;
  const requester = createQuoteRequester(
    () =>
      new Promise((resolve) => {
        calls += 1;
        resolveRequest = resolve;
      })
  );

  const p1 = requester.request({
    cartItems: [itemA],
    couponCode: 'welcome10',
    userKey: 'user-1',
  });
  const p2 = requester.request({
    cartItems: [{ ...itemA }],
    couponCode: 'welcome10',
    userKey: 'user-1',
  });

  assert.equal(calls, 1);
  resolveRequest({
    data: {
      data: {
        subtotal: 80,
        discount: 8,
        shippingFee: 0,
        tax: 0,
        total: 72,
        coupon: { code: 'WELCOME10', description: '10% off' },
      },
    },
  });

  const [r1, r2] = await Promise.all([p1, p2]);
  assert.equal(r1.status, 'ok');
  assert.equal(r2.status, 'ok');
  assert.equal(r1.resolvedCode, 'WELCOME10');

  // Resolved canonical code should not re-trigger a duplicate call.
  const r3 = await requester.request({
    cartItems: [itemA],
    couponCode: 'WELCOME10',
    userKey: 'user-1',
  });
  assert.equal(r3.status, 'deduplicated');
  assert.equal(calls, 1);
});

test('triggers fresh quote and aborts stale in-flight call when cart or coupon changes', async () => {
  const seen = [];
  const signals = [];
  const resolvers = [];
  const requester = createQuoteRequester((payload, config) => {
    seen.push(payload);
    signals.push(config?.signal);
    return new Promise((resolve) => {
      resolvers.push(resolve);
    });
  });

  const firstPromise = requester.request({
    cartItems: [itemA],
    couponCode: '',
    userKey: 'user-1',
  });
  assert.equal(seen.length, 1);
  assert.equal(signals[0].aborted, false);

  // Quantity changes before first request completes -> aborts first and sends updated payload.
  const secondPromise = requester.request({
    cartItems: [{ ...itemA, quantity: 2 }],
    couponCode: '',
    userKey: 'user-1',
  });
  assert.equal(seen.length, 2);
  assert.equal(signals[0].aborted, true);
  assert.equal(seen[1].items[0].quantity, 2);

  resolvers[0]({ data: { data: { subtotal: 80, discount: 0, shippingFee: 0, tax: 0, total: 80 } } });
  resolvers[1]({ data: { data: { subtotal: 160, discount: 0, shippingFee: 0, tax: 0, total: 160 } } });

  const [firstResult, secondResult] = await Promise.all([firstPromise, secondPromise]);
  assert.equal(firstResult.status, 'stale');
  assert.equal(secondResult.status, 'ok');
  assert.equal(secondResult.data.total, 160);

  // Coupon update triggers one new call.
  const couponPromise = requester.request({
    cartItems: [{ ...itemA, quantity: 2 }],
    couponCode: 'SAVE20',
    userKey: 'user-1',
  });
  assert.equal(seen.length, 3);
  assert.equal(seen[2].couponCode, 'SAVE20');
  resolvers[2]({
    data: {
      data: {
        subtotal: 160,
        discount: 20,
        shippingFee: 0,
        tax: 0,
        total: 140,
        coupon: { code: 'SAVE20' },
      },
    },
  });
  const couponResult = await couponPromise;
  assert.equal(couponResult.status, 'ok');
  assert.equal(couponResult.data.total, 140);
});

test('skips guest/empty/invalid bags and allows retry after failed quote', async () => {
  assert.equal(buildQuoteRequest([itemA], '', '').status, 'skip');
  assert.equal(buildQuoteRequest([], '', 'user-1').status, 'skip');
  assert.equal(buildQuoteRequest([{ id: 'p1', name: 'Sneaker', quantity: 1 }], '', 'user-1').status, 'invalid');

  let calls = 0;
  const requester = createQuoteRequester(async () => {
    calls += 1;
    if (calls === 1) {
      throw new Error('Temporary failure');
    }
    return {
      data: { data: { subtotal: 80, discount: 0, shippingFee: 5, tax: 0, total: 85 } },
    };
  });

  await assert.rejects(
    () => requester.request({ cartItems: [itemA], couponCode: '', userKey: 'user-1' }),
    /Temporary failure/
  );
  const retry = await requester.request({ cartItems: [itemA], couponCode: '', userKey: 'user-1' });
  assert.equal(retry.status, 'ok');
  assert.equal(retry.data.total, 85);
  assert.equal(calls, 2);
});
