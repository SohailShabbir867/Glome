import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listQuery } from '../src/validators/product.validator.js';
import { loginBody } from '../src/validators/auth.validator.js';

// Operator objects must not cross validated authentication and catalogue boundaries.
test('authentication rejects NoSQL operator objects', () => {
  assert.equal(loginBody.safeParse({ email: { $ne: null }, password: { $ne: null } }).success, false);
});

test('catalogue query rejects operator objects and caps page size', () => {
  assert.equal(listQuery.safeParse({ category: { $ne: null } }).success, false);
  assert.equal(listQuery.safeParse({ limit: '101' }).success, false);
  assert.equal(listQuery.parse({ limit: '9', page: '2' }).page, 2);
});
