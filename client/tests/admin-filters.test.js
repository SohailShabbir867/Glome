import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inventoryQueryParams } from '../src/features/inventory/queryParams.js';
import { staffOrdersQueryParams } from '../src/features/orders/queryParams.js';

test('inventory search and low-stock filter are serialized as API query parameters', () => {
  assert.deepEqual(inventoryQueryParams({ q: 'loafer', lowOnly: true, page: 1 }), {
    q: 'loafer', lowOnly: true, page: 1, limit: 20,
  });
  assert.equal(inventoryQueryParams({ q: '', lowOnly: false, page: 2 }).lowOnly, undefined);
});

test('orders search, status and assignment filters are serialized as API query parameters', () => {
  assert.deepEqual(staffOrdersQueryParams({ status: 'cancelled,returned', q: 'GL-261227-16', page: 1, mine: true }), {
    status: 'cancelled,returned', q: 'GL-261227-16', page: 1, limit: 15, mine: true,
  });
  assert.equal(staffOrdersQueryParams({ status: '', q: '', page: 1, mine: false }).status, undefined);
});
