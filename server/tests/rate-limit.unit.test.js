// Isolated unit & HTTP tests for TRIAGE-05 server rate-limiter hardening.
// Uses local in-memory Express apps/fixtures only — no live probing and no DB connections.
process.env.NODE_ENV = 'test';
process.env.STRIPE_MODE = 'off';
process.env.FIREBASE_GOOGLE_ENABLED = 'false';
process.env.FIREBASE_APPLE_ENABLED = 'false';
process.env.CRON_ENABLED = 'false';
process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/glome_unit_isolated_unused';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.JWT_ACCESS_SECRET = 'unit-test-access-secret-unit-test-access-secret-1234';
process.env.JWT_REFRESH_SECRET = 'unit-test-refresh-secret-unit-test-refresh-secret-1234';

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import cookieParser from 'cookie-parser';

const { envSchema } = await import('../src/config/env.js');
const { REFRESH_COOKIE } = await import('../src/services/token.service.js');
const {
  RATE_LIMIT_DEFAULTS,
  isReadMethod,
  isHealthPath,
  isDedicatedAuthPath,
  createApiReadLimiter,
  createApiWriteLimiter,
  createAuthLimiter,
  createRefreshLimiter,
} = await import('../src/middlewares/rateLimit.middleware.js');
const { default: mainApp } = await import('../src/app.js');

const startTempServer = async (app) => {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  return {
    baseUrl,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
};

describe('TRIAGE-05: rate-limit configuration and helper invariants', () => {
  test('production defaults preserve strict auth limits while separating read/write/refresh budgets', () => {
    assert.equal(RATE_LIMIT_DEFAULTS.AUTH_LIMIT, 20);
    assert.ok(RATE_LIMIT_DEFAULTS.API_READ_LIMIT >= 1200, 'read budget should accommodate storefront/admin traffic');
    assert.ok(RATE_LIMIT_DEFAULTS.API_WRITE_LIMIT < RATE_LIMIT_DEFAULTS.API_READ_LIMIT);
    assert.ok(RATE_LIMIT_DEFAULTS.REFRESH_COOKIE_LIMIT >= 100);
    assert.ok(RATE_LIMIT_DEFAULTS.REFRESH_ANON_LIMIT >= 100);

    assert.equal(isReadMethod({ method: 'GET' }), true);
    assert.equal(isReadMethod({ method: 'HEAD' }), true);
    assert.equal(isReadMethod({ method: 'POST' }), false);

    assert.equal(isHealthPath({ originalUrl: '/api/v1/health' }), true);
    assert.equal(isHealthPath({ originalUrl: '/v1/health?ping=1' }), true);
    assert.equal(isHealthPath({ originalUrl: '/api/v1/products' }), false);

    assert.equal(isDedicatedAuthPath({ originalUrl: '/api/v1/auth/refresh' }), true);
    assert.equal(isDedicatedAuthPath({ originalUrl: '/api/v1/auth/login' }), true);
    assert.equal(isDedicatedAuthPath({ originalUrl: '/api/v1/auth/me' }), false);
    assert.equal(isDedicatedAuthPath({ originalUrl: '/api/v1/orders' }), false);
  });

  test('envSchema validates explicit TRUST_PROXY_HOPS and rejects permissive boolean values', () => {
    const base = {
      NODE_ENV: 'test',
      JWT_ACCESS_SECRET: 'a'.repeat(32),
      JWT_REFRESH_SECRET: 'b'.repeat(32),
    };
    assert.equal(envSchema.safeParse({ ...base, TRUST_PROXY_HOPS: '2' }).data.TRUST_PROXY_HOPS, 2);
    assert.equal(envSchema.safeParse({ ...base, TRUST_PROXY_HOPS: '0' }).data.TRUST_PROXY_HOPS, 0);
    assert.equal(envSchema.safeParse({ ...base, TRUST_PROXY_HOPS: '' }).data.TRUST_PROXY_HOPS, undefined);
    assert.equal(envSchema.safeParse({ ...base, TRUST_PROXY_HOPS: 'true' }).success, false);
    assert.equal(envSchema.safeParse({ ...base, TRUST_PROXY_HOPS: '-1' }).success, false);
    assert.equal(envSchema.safeParse({ ...base, TRUST_PROXY_HOPS: '9' }).success, false);
  });
});

describe('TRIAGE-05: isolated read/write/auth/refresh bucket separation & Retry-After headers', () => {
  test('writes and auth requests do not starve storefront GET reads, health skips limits, and 429s emit Retry-After', async () => {
    const app = express();
    app.use(cookieParser());
    app.use(
      '/api/v1',
      createApiReadLimiter({ windowMs: 60_000, limit: 2 }),
      createApiWriteLimiter({ windowMs: 60_000, limit: 2 }),
    );
    app.get('/api/v1/health', (req, res) => res.json({ ok: true }));
    app.get('/api/v1/products', (req, res) => res.json({ ok: true }));
    app.post('/api/v1/orders', (req, res) => res.status(201).json({ ok: true }));
    app.post('/api/v1/auth/login', createAuthLimiter({ windowMs: 60_000, limit: 2 }), (req, res) =>
      res.status(401).json({ success: false }),
    );

    const { baseUrl, close } = await startTempServer(app);
    try {
      // Exhaust write bucket (2 allowed, 3rd -> 429 with Retry-After + RateLimit)
      assert.equal((await fetch(`${baseUrl}/api/v1/orders`, { method: 'POST' })).status, 201);
      assert.equal((await fetch(`${baseUrl}/api/v1/orders`, { method: 'POST' })).status, 201);
      const write429 = await fetch(`${baseUrl}/api/v1/orders`, { method: 'POST' });
      assert.equal(write429.status, 429);
      assert.ok(Number(write429.headers.get('retry-after')) > 0, '429 must include positive Retry-After header');
      assert.ok(write429.headers.get('ratelimit'), '429 must include draft-7 RateLimit header');
      const writeBody = await write429.json();
      assert.equal(writeBody.success, false);

      // Even with writes exhausted, GET /products still succeeds on its separate read bucket
      assert.equal((await fetch(`${baseUrl}/api/v1/products`)).status, 200);
      assert.equal((await fetch(`${baseUrl}/api/v1/products`)).status, 200);
      const read429 = await fetch(`${baseUrl}/api/v1/products`);
      assert.equal(read429.status, 429);
      assert.ok(Number(read429.headers.get('retry-after')) > 0);

      // Health probe still succeeds even when both read and write buckets are exhausted
      const healthRes = await fetch(`${baseUrl}/api/v1/health`);
      assert.equal(healthRes.status, 200);
      assert.equal(healthRes.headers.get('ratelimit'), null);

      // Dedicated authLimiter still enforces brute-force cap independently of apiWriteLimiter
      assert.equal((await fetch(`${baseUrl}/api/v1/auth/login`, { method: 'POST' })).status, 401);
      assert.equal((await fetch(`${baseUrl}/api/v1/auth/login`, { method: 'POST' })).status, 401);
      const auth429 = await fetch(`${baseUrl}/api/v1/auth/login`, { method: 'POST' });
      assert.equal(auth429.status, 429);
      assert.ok(Number(auth429.headers.get('retry-after')) > 0);
    } finally {
      await close();
    }
  });

  test('anonymous cookie-less refresh probes cannot exhaust signed-in users refresh quota', async () => {
    const app = express();
    app.use(cookieParser());
    app.use('/api/v1', createApiReadLimiter({ windowMs: 60_000, limit: 2 }), createApiWriteLimiter({ windowMs: 60_000, limit: 1 }));
    app.post(
      '/api/v1/auth/refresh',
      createRefreshLimiter({ windowMs: 60_000, cookieLimit: 2, anonLimit: 2 }),
      (req, res) => {
        if (!req.cookies?.[REFRESH_COOKIE]) return res.status(401).json({ success: false, message: 'No session' });
        return res.status(200).json({ success: true });
      },
    );
    app.get('/api/v1/settings/public', (req, res) => res.json({ ok: true }));

    const { baseUrl, close } = await startTempServer(app);
    try {
      // Exhaust anonymous cookie-less refresh probes
      assert.equal((await fetch(`${baseUrl}/api/v1/auth/refresh`, { method: 'POST' })).status, 401);
      assert.equal((await fetch(`${baseUrl}/api/v1/auth/refresh`, { method: 'POST' })).status, 401);
      const anon429 = await fetch(`${baseUrl}/api/v1/auth/refresh`, { method: 'POST' });
      assert.equal(anon429.status, 429);
      assert.ok(Number(anon429.headers.get('retry-after')) > 0);

      // Storefront GET reads remain completely unaffected
      assert.equal((await fetch(`${baseUrl}/api/v1/settings/public`)).status, 200);

      // Authenticated cookie-bearing refreshes remain completely unaffected by anonymous probes
      const cookieHeader = `${REFRESH_COOKIE}=dummy-session-cookie`;
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/auth/refresh`, { method: 'POST', headers: { cookie: cookieHeader } })).status,
        200,
      );
      assert.equal(
        (await fetch(`${baseUrl}/api/v1/auth/refresh`, { method: 'POST', headers: { cookie: cookieHeader } })).status,
        200,
      );
      const cookie429 = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
        method: 'POST',
        headers: { cookie: cookieHeader },
      });
      assert.equal(cookie429.status, 429);
      assert.ok(Number(cookie429.headers.get('retry-after')) > 0);
    } finally {
      await close();
    }
  });

  test('trust proxy hop count isolates distinct clients behind a 2-hop Cloudflare + Nginx chain', async () => {
    const buildProxyApp = (hops) => {
      const app = express();
      app.set('trust proxy', hops);
      app.get('/api/v1/products', createApiReadLimiter({ windowMs: 60_000, limit: 1 }), (req, res) =>
        res.json({ ip: req.ip }),
      );
      return app;
    };

    // Under 1 hop, two clients sharing a Cloudflare edge IP (172.70.1.5) collide in one bucket
    const oneHop = await startTempServer(buildProxyApp(1));
    try {
      const r1 = await fetch(`${oneHop.baseUrl}/api/v1/products`, {
        headers: { 'x-forwarded-for': '203.0.113.10, 172.70.1.5' },
      });
      assert.equal(r1.status, 200);
      assert.equal((await r1.json()).ip, '172.70.1.5');

      const r2 = await fetch(`${oneHop.baseUrl}/api/v1/products`, {
        headers: { 'x-forwarded-for': '203.0.113.11, 172.70.1.5' },
      });
      assert.equal(r2.status, 429);
    } finally {
      await oneHop.close();
    }

    // Under 2 hops, each client resolves to its own IP and gets its own bucket
    const twoHops = await startTempServer(buildProxyApp(2));
    try {
      const r1 = await fetch(`${twoHops.baseUrl}/api/v1/products`, {
        headers: { 'x-forwarded-for': '203.0.113.10, 172.70.1.5' },
      });
      assert.equal(r1.status, 200);
      assert.equal((await r1.json()).ip, '203.0.113.10');

      const r2 = await fetch(`${twoHops.baseUrl}/api/v1/products`, {
        headers: { 'x-forwarded-for': '203.0.113.11, 172.70.1.5' },
      });
      assert.equal(r2.status, 200);
      assert.equal((await r2.json()).ip, '203.0.113.11');
    } finally {
      await twoHops.close();
    }
  });

  test('mounted main app wires apiReadLimiter, apiWriteLimiter, and refreshLimiter cleanly', async () => {
    const { baseUrl, close } = await startTempServer(mainApp);
    try {
      const health = await fetch(`${baseUrl}/api/v1/health`);
      assert.equal(health.status, 200);
      assert.equal(health.headers.get('ratelimit'), null);

      const anonRefresh = await fetch(`${baseUrl}/api/v1/auth/refresh`, { method: 'POST' });
      assert.equal(anonRefresh.status, 401);
      assert.ok(anonRefresh.headers.get('ratelimit'), 'refreshLimiter should emit RateLimit header');
    } finally {
      await close();
    }
  });
});
