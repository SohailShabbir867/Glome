import { test } from 'node:test';
import assert from 'node:assert/strict';
import { galleryFor, bagLink, filteredOption, firstOption, matchVariant, productLink, selectedPrice, storeProduct } from '../src/features/shop/utils/storeProduct.js';
import { paymentLabels } from '../src/lib/paymentLabels.js';
import { estimateBag } from '../src/features/cart/estimateBag.js';
import { reconcileBag } from '../src/features/cart/reconcileBag.js';

// Emulate independent browser storage keys without touching the user's real browser.
const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  value: {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  },
});
const { default: reducer, addToCart, setCartUser, replaceItems } = await import('../src/features/cart/cartSlice.js');
const product = storeProduct({
  _id: 'runner', name: 'Runner', price: 120, discountPercent: 10, finalPrice: 108,
  variants: [
    { _id: '1', color: { name: 'Ivory' }, size: '40', inStock: true },
    { _id: '2', color: { name: 'Ivory' }, size: '41', inStock: false },
    { _id: '3', color: { name: 'Forest' }, size: '41', priceOverride: 140, inStock: true },
  ],
});
const purchase = (color, size) => addToCart({ product, selectedColor: color, selectedSize: size, quantity: 1 });

test('the selected color, size and discount belong to the same variant', () => {
  assert.equal(matchVariant(product, 'Ivory', '41'), undefined);
  assert.equal(matchVariant(product, 'Forest', '40'), undefined);
  assert.equal(firstOption(product, 'Forest').size, '41');
  assert.equal(selectedPrice(product, firstOption(product, 'Forest')), 126);
  assert.equal(selectedPrice(product, firstOption(product, 'Ivory')), 108);
  assert.equal(reducer(undefined, purchase('Ivory', '41')).items.length, 0);
  assert.equal(reducer(undefined, purchase('Forest', '40')).items.length, 0);
});

test('guest lines transfer once and delayed account responses cannot replace another bag', () => {
  const guest = reducer(undefined, purchase('Ivory', '40'));
  const signedIn = reducer(guest, setCartUser('A'));
  assert.equal(signedIn.pendingGuest.length, 1);
  const saved = reducer(signedIn, replaceItems({ owner: 'A', items: signedIn.items }));
  assert.equal(saved.pendingGuest.length, 0);
  assert.equal(reducer(saved, setCartUser('A')), saved);
  const other = reducer(saved, setCartUser('B'));
  assert.equal(other.items.length, 0);
  assert.equal(reducer(other, replaceItems({ owner: 'A', items: saved.items })), other);
  const signedOut = reducer(other, setCartUser('guest'));
  assert.equal(signedOut.items.length, 0);
  const restored = reducer(signedOut, setCartUser('A'));
  assert.equal(restored.pendingGuest.length, 0);
  assert.equal(restored.items[0].quantity, 1);
});

test('edits made in flight preserve server prices, removals and previously saved products', () => {
  const before = [{ variantId: 'a', quantity: 1 }, { variantId: 'b', quantity: 1 }];
  const saved = [{ variantId: 'a', quantity: 2, price: 108 }, before[1], { variantId: 'c', quantity: 1 }];
  const current = [{ variantId: 'a', quantity: 2, price: 120 }];
  assert.deepEqual(reconcileBag(saved, before, current), [{ variantId: 'a', quantity: 3, price: 108 }, saved[2]]);
});

// A filtered shoe must not silently revert to the first variant when the shopper opens it.
test('filtered cards carry the exact variant into the product link', () => {
  const forest = filteredOption(product, 'Forest', ['41']);
  assert.equal(selectedPrice(product, forest), 126);
  assert.equal(productLink({ slug: 'trail-runner' }, forest), '/product/trail-runner?variant=3');
  assert.equal(filteredOption(product, 'Ivory', ['41']).inStock, false);
  assert.equal(filteredOption(product, '', ['41']).color.name, 'Forest');
});

// Entering the product again from either bag must preserve the selected SKU and its discount.
test('bag lines retain the discounted price and open the variant from a saved bag', () => {
  const state = reducer(undefined, addToCart({
    product: { ...product, slug: 'trail-runner' }, selectedSize: '41', selectedColor: 'Forest',
  }));
  assert.equal(state.items[0].price, 126);
  assert.equal(bagLink(state.items[0]), '/product/trail-runner?variant=3');
  assert.equal(bagLink({}), '/shop');
});

// Shipping eligibility can change when the coupon drops the subtotal below the threshold.
test('bag estimates use store settings after discounts and avoid invented delivery rates', () => {
  const settings = { shipping: { freeShippingThreshold: 75, flatFee: 5 }, taxRate: 7.5 };
  assert.deepEqual(estimateBag(80, 10, settings), { taxable: 70, shippingCost: 5, tax: 5.25, estimatedTotal: 80.25 });
  assert.equal(estimateBag(80, 5, settings).shippingCost, 0);
  assert.deepEqual(estimateBag(80, 10), { taxable: 70 });
});

// The same item may have a shared detail photo and unique swatch previews.
test('selecting a colour changes card, detail and bag images without mixing colourways', () => {
  const sample = { ...product, images: [
    { url: 'detail' }, { url: 'white', color: 'Ivory' },
    { url: 'green', thumbnail: 'green-sm', color: 'Forest' },
  ] };
  assert.deepEqual(galleryFor(sample, 'Forest'), ['green', 'detail']);
  assert.deepEqual(galleryFor(sample, 'Forest', true), ['green-sm', 'detail']);
  assert.deepEqual(galleryFor(sample, 'Ivory'), ['white', 'detail']);
  assert.deepEqual(galleryFor(sample, 'Other'), ['detail']);
  const bag = reducer(undefined, addToCart({ product: sample, selectedColor: 'Forest', selectedSize: '41' }));
  assert.equal(bag.items[0].image, 'green-sm');
});

// Marketing surfaces must never imply that a shopper can pay a demo store.
test('footer and shipping labels follow the payment methods returned by checkout', () => {
  const paymentMethods = ['cod', 'card', 'bank_transfer'];
  assert.deepEqual(paymentLabels(), []);
  assert.deepEqual(paymentLabels({ store: { demo: true }, paymentMethods }), []);
  assert.deepEqual(paymentLabels({ paymentMethods: ['cod'] }), ['Cash on delivery']);
  assert.deepEqual(paymentLabels({ paymentMethods }), ['Cash on delivery', 'Card via Stripe', 'Bank transfer']);
});
