import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCheckoutSettings } from '../src/features/checkout/loadCheckoutSettings.js';

test('checkout applies settings while mounted and ignores a late response after cleanup', async () => {
  let resolve;
  const pending = new Promise((r) => { resolve = r; });
  const applied = [];
  const api = { get: (path) => { assert.equal(path, '/settings/public'); return pending; } };
  const cleanup = loadCheckoutSettings(api, (value) => applied.push(value));
  assert.equal(typeof cleanup, 'function');
  cleanup();
  resolve({ data: { data: { currency: 'USD' } } });
  await pending;
  await Promise.resolve();
  assert.deepEqual(applied, []);
  const cleanup2 = loadCheckoutSettings({ get: async () => ({ data: { data: { currency: 'EUR' } } }) }, (value) => applied.push(value));
  await Promise.resolve();
  assert.deepEqual(applied, [{ currency: 'EUR' }]);
  cleanup2();
});
