import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startApp, stopApp, api } from './helpers.js';
import app from '../src/app.js';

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

test('global rate limiter is applied to both /api/v1 and /v1 mounts (INF-016, SRV-008)', async () => {
  // Health probes intentionally bypass rate limits. Use an unknown API path to verify
  // the shared limiter is mounted on both prefixes without testing the health exemption.
  const rawApiRes = await api('/__rate_limit_probe', { raw: true });
  assert.equal(rawApiRes.status, 404);
  assert.ok(rawApiRes.headers.get('ratelimit'), 'Rate limit header should be present on /api/v1');

  // /v1 prefix
  const v1Url = rawApiRes.url.replace('/api/v1/__rate_limit_probe', '/v1/__rate_limit_probe');
  const rawV1Res = await fetch(v1Url);
  assert.equal(rawV1Res.status, 404);
  assert.ok(rawV1Res.headers.get('ratelimit'), 'Rate limit header should be present on /v1');
});

test('malformed JSON body returns 400 Bad Request instead of 500 (LIVE-007)', async () => {
  const rawApiRes = await api('/health', { raw: true });
  const url = rawApiRes.url.replace('/api/v1/health', '/api/v1/contact');
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{"name": "test", bad json syntax',
  });
  assert.equal(res.status, 400);
  const data = await res.json();
  assert.equal(data.success, false);
  assert.match(data.message, /malformed json/i);
});

test('X-Request-Id header validates client input and falls back to UUID (LIVE-014)', async () => {
  const rawApiRes = await api('/health', { raw: true });
  const url = rawApiRes.url;

  // Valid client-provided request ID
  const validRes = await fetch(url, {
    headers: { 'X-Request-Id': 'client-trace-12345' },
  });
  assert.equal(validRes.status, 200);
  assert.equal(validRes.headers.get('x-request-id'), 'client-trace-12345');

  // Invalid client-provided request ID with disallowed characters
  const invalidRes = await fetch(url, {
    headers: { 'X-Request-Id': 'bad<script>id$$' },
  });
  assert.equal(invalidRes.status, 200);
  const resId = invalidRes.headers.get('x-request-id');
  assert.notEqual(resId, 'bad<script>id$$');
  assert.match(resId, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
});
