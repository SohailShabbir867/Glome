import { test } from 'node:test';
import assert from 'node:assert/strict';
import { money, setCurrency } from '../src/lib/format.js';

test('admin currency KPI values use fixed two-decimal currency formatting', () => {
  setCurrency('USD');
  assert.equal(money(1234.5), '$1,234.50');
});
