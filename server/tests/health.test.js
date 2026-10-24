import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { startApp, stopApp, api } from './helpers.js';

before(startApp);
after(stopApp);

test('Express app exports correctly and sets X-Request-Id header', async () => {
  assert.ok(app);
  const res = await api('/health');
  assert.equal(res.status, 200);
  assert.ok(res.headers.get('x-request-id'));
});

test('invalid slug and cast errors are sanitized without echoing internal values', async () => {
  // Test invalid slug with special characters rejected by slug validator
  const badSlugRes = await api('/products/invalid_slug$#@!');
  assert.equal(badSlugRes.status, 400);

  // Test sanitized CastError response does not echo injected value
  const badReviewSlugRes = await api('/products/bad_slug$$/reviews');
  assert.equal(badReviewSlugRes.status, 400);
  assert.equal(badReviewSlugRes.message.includes('$$'), false);
});
