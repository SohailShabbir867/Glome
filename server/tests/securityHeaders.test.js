import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import http from 'node:http';

process.env.NODE_ENV ||= 'test';
process.env.JWT_ACCESS_SECRET ||= 'header-test-access-secret-long-enough-1234';
process.env.JWT_REFRESH_SECRET ||= 'header-test-refresh-secret-long-enough-1234';

const { default: app } = await import('../src/app.js');

const nginxConfigs = [
  new URL('../../deploy/nginx/glome.devsohail.tech.conf', import.meta.url),
  new URL('../../nginx.vps.conf.example', import.meta.url),
  new URL('../../client/nginx.conf', import.meta.url),
];

test('API responses emit one copy of each Helmet and CSP security header', async () => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/__security_header_probe__`);

    assert.equal(response.status, 404);
    for (const name of [
      'content-security-policy',
      'cross-origin-opener-policy',
      'referrer-policy',
      'x-content-type-options',
      'x-frame-options',
    ]) {
      const value = response.headers.get(name);
      assert.ok(value, `${name} should be present`);
      assert.equal(value.includes(','), false, `${name} should not be combined with a duplicate value`);
    }
  } finally {
    await new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
  }
});

test('Nginx API proxies keep one canonical security-header layer and permit Cloudflare Web Analytics', async () => {
  for (const configUrl of nginxConfigs) {
    const config = await readFile(configUrl, 'utf8');
    const apiLocation = config.match(/location\s+\^~\s+\/api\/\s*\{([\s\S]*?)\n\s*\}/)?.[1];
    assert.ok(apiLocation, `${configUrl.pathname} should define the API proxy location`);

    for (const name of [
      'Content-Security-Policy',
      'Cross-Origin-Opener-Policy',
      'Referrer-Policy',
      'Strict-Transport-Security',
      'X-Content-Type-Options',
      'X-Frame-Options',
    ]) {
      assert.match(apiLocation, new RegExp(`proxy_hide_header\\s+${name};`, 'i'), `${name} should come from Nginx only`);
    }

    assert.match(config, /script-src[^;]*https:\/\/static\.cloudflareinsights\.com/i);
    assert.match(config, /connect-src[^;]*https:\/\/cloudflareinsights\.com/i);
  }
});
