import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldRefresh, isRejectedSession, shouldRetryQuery } from '../src/lib/requestPolicy.js';

test('refresh only a failed authenticated request, once, outside auth routes', () => {
  assert.equal(shouldRefresh(401, false, false, 'Bearer token'), true);
  assert.equal(shouldRefresh(401, false, false, undefined), false);
  assert.equal(shouldRefresh(401, true, false, 'Bearer token'), false);
  assert.equal(shouldRefresh(401, false, true, 'Bearer token'), false);
  assert.equal(shouldRefresh(429, false, false, 'Bearer token'), false);
});
test('only an explicitly rejected refresh ends the session', () => {
  assert.equal(isRejectedSession({ response: { status: 401 } }), true);
  for (const error of [{ response: { status: 429 } }, { response: { status: 500 } }, {}]) {
    assert.equal(isRejectedSession(error), false);
  }
});
test('rate limits are not retried; other failures retain one retry', () => {
  assert.equal(shouldRetryQuery(0, { response: { status: 429 } }), false);
  assert.equal(shouldRetryQuery(0, { response: { status: 500 } }), true);
  assert.equal(shouldRetryQuery(1, {}), false);
});
