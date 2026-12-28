// Isolated unit & HTTP route-guard tests for RBAC-SCOPED-READ-001, A12-RBAC-001, and A10-SEC-001.
// Uses strictly in-memory fixtures and never connects to or writes to any database.
process.env.NODE_ENV = 'test';
process.env.STRIPE_MODE = 'off';
process.env.FIREBASE_GOOGLE_ENABLED = 'false';
process.env.FIREBASE_APPLE_ENABLED = 'false';
process.env.CRON_ENABLED = 'false';
process.env.MONGO_URI = 'mongodb://127.0.0.1:27017/glome_unit_isolated_unused';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.JWT_ACCESS_SECRET = 'unit-test-access-secret-unit-test-access-secret-1234';
process.env.JWT_REFRESH_SECRET = 'unit-test-refresh-secret-unit-test-refresh-secret-1234';

import { test, describe, before, after, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

const { env } = await import('../src/config/env.js');
const { ROLES, OWNER_ROLES, STAFF_ROLES, PERMISSIONS, hasPermission } = await import('../src/constants/roles.js');
const { authorize, permit, protect } = await import('../src/middlewares/auth.middleware.js');
const { User } = await import('../src/models/User.model.js');
const { AuditLog } = await import('../src/models/AuditLog.model.js');
const { default: apiRoutes } = await import('../src/routes/index.js');
const { default: app } = await import('../src/app.js');

const oid = (hexSuffix) => new mongoose.Types.ObjectId(hexSuffix.padStart(24, '0'));

const makeFixture = ({ id, role, permissions = [], status = 'active', name = 'Fixture User', email = 'fixture@test.local' }) => {
  const _id = oid(id);
  return {
    _id,
    name,
    email,
    role,
    status,
    permissions,
    changedPasswordAfter: () => false,
    toJSON() {
      return { _id: String(_id), name: this.name, email: this.email, role: this.role, status: this.status, permissions: this.permissions };
    },
  };
};

const FIXTURES = {
  superAdmin: makeFixture({ id: '1', role: ROLES.SUPER_ADMIN, name: 'Super Owner', email: 'super@test.local' }),
  fullAdmin: makeFixture({ id: '2', role: ROLES.ADMIN, permissions: [], name: 'Full Store Admin', email: 'full@test.local' }),
  ordersAdmin: makeFixture({ id: '3', role: ROLES.ADMIN, permissions: ['dashboard', 'orders', 'exchanges', 'customers', 'messages'], name: 'Orders Admin', email: 'orders@test.local' }),
  ordersOnlyAdmin: makeFixture({ id: '4', role: ROLES.ADMIN, permissions: ['orders'], name: 'Orders Only Admin', email: 'orders-only@test.local' }),
  catalogAdmin: makeFixture({ id: '5', role: ROLES.ADMIN, permissions: ['dashboard', 'products', 'inventory', 'reviews'], name: 'Catalog Admin', email: 'catalog@test.local' }),
  catalogWriteAdmin: makeFixture({ id: '6', role: ROLES.ADMIN, permissions: ['products', 'inventory', 'products.manage', 'inventory.adjust'], name: 'Catalog Write Admin', email: 'catalog-write@test.local' }),
  marketingAdmin: makeFixture({ id: '7', role: ROLES.ADMIN, permissions: ['dashboard', 'marketing', 'automations', 'discounts'], name: 'Marketing Admin', email: 'marketing@test.local' }),
  marketingSenderAdmin: makeFixture({ id: '8', role: ROLES.ADMIN, permissions: ['marketing', 'marketing.manage', 'marketing.send'], name: 'Marketing Sender', email: 'marketing-send@test.local' }),
  customer: makeFixture({ id: '9', role: ROLES.CUSTOMER, permissions: [], name: 'Shopper', email: 'customer@test.local' }),
  customerWithStalePerms: makeFixture({ id: 'a', role: ROLES.CUSTOMER, permissions: ['orders', 'store.settings'], name: 'Stale Customer', email: 'stale@test.local' }),
};

const FIXTURE_BY_ID = new Map(Object.values(FIXTURES).map((u) => [String(u._id), u]));

const signToken = (user) =>
  jwt.sign({ sub: String(user._id), role: user.role }, env.JWT_ACCESS_SECRET, { expiresIn: '15m' });

const runMiddleware = (mw, user) =>
  new Promise((resolve) => {
    const req = { user };
    mw(req, {}, (err) => resolve(err || null));
  });

const extractMountPath = (layer) => {
  if (typeof layer.match !== 'function') return '';
  if (layer.match('/__probe_unmatched__')) return '';
  for (const p of ['/staff/marketing', '/assistant', '/account', '/auth']) {
    if (layer.match(`${p}/probe`)) return p;
  }
  return null;
};

// Collect all Express middlewares on a mounted route in `apiRoutes` up to (excluding) the terminal controller
// so we can verify both 403 denials and authorized pass-through against the real mounted route graph without DB calls.
const collectRouteGuards = (method, fullPath) => {
  const upper = method.toUpperCase();
  const target = fullPath.replace(/^\/api\/v1/, '');

  const walk = (stack, prefix, inherited) => {
    const running = [...inherited];
    for (const layer of stack) {
      if (layer.route) {
        const routePath = (prefix + layer.route.path).replace(/\/+/g, '/');
        const matchesMethod = Boolean(layer.route.methods?.[upper.toLowerCase()]);
        if (matchesMethod && routePath === target) {
          const handlers = layer.route.stack.map((s) => s.handle);
          return [...running, ...handlers.slice(0, -1)];
        }
      } else if (Array.isArray(layer.handle?.stack)) {
        const mountPath = extractMountPath(layer);
        if (mountPath === null) continue;
        const nextPrefix = (prefix + mountPath).replace(/\/+/g, '/').replace(/\/$/, '') || '';
        const found = walk(layer.handle.stack, nextPrefix, running);
        if (found) return found;
      } else if (typeof layer.handle === 'function' && layer.handle.length <= 3) {
        if (!prefix || target.startsWith(prefix)) {
          running.push(layer.handle);
        }
      }
    }
    return null;
  };

  return walk(apiRoutes.stack, '', []);
};

const runAuthGuardsOnly = async (method, routePattern, user) => {
  const guards = collectRouteGuards(method, routePattern);
  assert.ok(guards && guards.length > 0, `Could not resolve route guards for ${method} ${routePattern}`);
  const req = {
    method: method.toUpperCase(),
    headers: user ? { authorization: `Bearer ${signToken(user)}` } : {},
    cookies: {},
    params: { id: String(oid('99')), job: 'lowStockAlerts' },
    query: {},
    body: {},
  };
  let authMiddlewareCount = 0;
  for (const fn of guards) {
    const src = fn.toString();
    const isAuth = fn === protect || src.includes('requiredPermissions') || src.includes('hasPermission');
    if (!isAuth) continue;
    authMiddlewareCount += 1;

    const err = await new Promise((resolve) => {
      try {
        const ret = fn(req, {}, (e) => resolve(e || null));
        if (ret && typeof ret.then === 'function') {
          ret.catch((e) => resolve(e));
        }
      } catch (e) {
        resolve(e);
      }
    });
    if (err) return err.statusCode || 500;
  }
  assert.ok(authMiddlewareCount >= 2, `Expected protect + authorize on ${method} ${routePattern}, found ${authMiddlewareCount}`);
  return 200;
};

describe('authorize(), permit(), and hasPermission() unit enforcement', () => {
  test('role membership never bypasses required permission keys for scoped admins', async () => {
    const ordersGate = authorize(OWNER_ROLES, 'orders');
    const settingsGate = authorize(OWNER_ROLES, PERMISSIONS.STORE_SETTINGS);
    const teamGate = authorize(OWNER_ROLES, PERMISSIONS.STAFF_MANAGE);
    const roleOnlyGate = authorize(OWNER_ROLES);

    // Super admin and unscoped full admin pass all gates
    for (const gate of [ordersGate, settingsGate, teamGate, roleOnlyGate]) {
      assert.equal(await runMiddleware(gate, FIXTURES.superAdmin), null);
      assert.equal(await runMiddleware(gate, FIXTURES.fullAdmin), null);
    }

    // Orders-only admin passes orders, is denied on settings, team, and role-only owner routes
    assert.equal(await runMiddleware(ordersGate, FIXTURES.ordersOnlyAdmin), null);
    assert.equal((await runMiddleware(settingsGate, FIXTURES.ordersOnlyAdmin))?.statusCode, 403);
    assert.equal((await runMiddleware(teamGate, FIXTURES.ordersOnlyAdmin))?.statusCode, 403);
    assert.equal((await runMiddleware(roleOnlyGate, FIXTURES.ordersOnlyAdmin))?.statusCode, 403);

    // Catalog admin is denied on orders, settings, team
    assert.equal((await runMiddleware(ordersGate, FIXTURES.catalogAdmin))?.statusCode, 403);
    assert.equal((await runMiddleware(settingsGate, FIXTURES.catalogAdmin))?.statusCode, 403);
    assert.equal((await runMiddleware(teamGate, FIXTURES.catalogAdmin))?.statusCode, 403);

    // Customers (even with stale permissions array) are always denied
    assert.equal(hasPermission(FIXTURES.customerWithStalePerms, 'orders'), false);
    assert.equal((await runMiddleware(ordersGate, FIXTURES.customerWithStalePerms))?.statusCode, 403);
    assert.equal((await runMiddleware(permit('orders'), FIXTURES.customerWithStalePerms))?.statusCode, 403);

    // Anonymous caller gets 401
    assert.equal((await runMiddleware(ordersGate, null))?.statusCode, 401);
  });
});

describe('RBAC-SCOPED-READ-001 & A12-RBAC-001: staff route enforcement (isolated HTTP & route-guard matrix)', () => {
  let server;
  let baseUrl;
  let originalFindById;

  before(async () => {
    originalFindById = User.findById;
    User.findById = (id) => Promise.resolve(FIXTURE_BY_ID.get(String(id)) || null);

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
  });

  after(async () => {
    User.findById = originalFindById;
    await new Promise((resolve) => server.close(resolve));
  });

  const request = async (method, path, user, body) => {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        ...(user ? { authorization: `Bearer ${signToken(user)}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = {};
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
    return { status: res.status, ...json };
  };

  test('out-of-scope GET and write requests return real HTTP 403 across Orders, Catalog, Marketing, Team, and Settings', async () => {
    const sampleId = String(oid('55'));

    // Orders admin must be denied on Catalog, Settings, Team, Marketing, Coupons, Logs, Reports, Exports, Reindex
    for (const [method, path] of [
      ['GET', '/staff/products'],
      ['GET', '/staff/inventory'],
      ['GET', '/staff/categories'],
      ['GET', '/staff/settings'],
      ['PUT', '/staff/settings'],
      ['GET', '/staff/team'],
      ['GET', '/staff/marketing/campaigns'],
      ['GET', '/staff/marketing/automations'],
      ['GET', '/staff/coupons'],
      ['GET', '/staff/audit-log'],
      ['GET', '/staff/analytics/admin'],
      ['GET', '/staff/export/orders'],
      ['POST', '/assistant/reindex'],
      ['POST', `/staff/orders/${sampleId}/refund`],
    ]) {
      const res = await request(method, path, FIXTURES.ordersAdmin);
      assert.equal(res.status, 403, `Orders admin should get 403 on ${method} ${path}, got ${res.status}`);
    }

    // Catalog admin must be denied on Orders, Exchanges, Customers, Messages, Settings, Team, Marketing, Coupons
    for (const [method, path] of [
      ['GET', '/staff/orders'],
      ['GET', '/staff/exchanges'],
      ['GET', '/staff/customers'],
      ['GET', '/staff/messages'],
      ['GET', '/staff/settings'],
      ['GET', '/staff/team'],
      ['GET', '/staff/marketing/campaigns'],
      ['GET', '/staff/marketing/automations'],
      ['GET', '/staff/coupons'],
      ['POST', '/staff/products'],
      ['POST', `/staff/products/${sampleId}/stock`],
    ]) {
      const res = await request(method, path, FIXTURES.catalogAdmin);
      assert.equal(res.status, 403, `Catalog admin should get 403 on ${method} ${path}, got ${res.status}`);
    }

    // Marketing admin must be denied on Orders, Products, Inventory, Settings, Team, Campaign Send, Automation Run
    for (const [method, path] of [
      ['GET', '/staff/orders'],
      ['GET', '/staff/products'],
      ['GET', '/staff/inventory'],
      ['GET', '/staff/settings'],
      ['GET', '/staff/team'],
      ['POST', '/staff/marketing/campaigns'],
      ['POST', `/staff/marketing/campaigns/${sampleId}/send`],
      ['POST', '/staff/marketing/automations/lowStockAlerts/run'],
    ]) {
      const res = await request(method, path, FIXTURES.marketingAdmin);
      assert.equal(res.status, 403, `Marketing admin should get 403 on ${method} ${path}, got ${res.status}`);
    }

    // Orders-only admin cannot cross into exchanges, customers, or messages
    for (const path of ['/staff/exchanges', '/staff/customers', '/staff/messages']) {
      const res = await request('GET', path, FIXTURES.ordersOnlyAdmin);
      assert.equal(res.status, 403, `Orders-only admin should get 403 on GET ${path}, got ${res.status}`);
    }

    // Anonymous caller gets 401
    assert.equal((await request('GET', '/staff/orders', null)).status, 401);
    assert.equal((await request('GET', '/staff/marketing/campaigns', null)).status, 401);
  });

  test('every scoped route grants authorized callers (200) and denies unauthorized callers (403)', async () => {
    const cases = [
      // [method, routePattern, allowedFixtures, deniedFixtures]
      ['GET', '/api/v1/staff/orders', [FIXTURES.superAdmin, FIXTURES.fullAdmin, FIXTURES.ordersAdmin, FIXTURES.ordersOnlyAdmin], [FIXTURES.catalogAdmin, FIXTURES.marketingAdmin, FIXTURES.customer]],
      ['GET', '/api/v1/staff/orders/:id/invoice', [FIXTURES.superAdmin, FIXTURES.fullAdmin, FIXTURES.ordersAdmin], [FIXTURES.catalogAdmin, FIXTURES.marketingAdmin, FIXTURES.customer]],
      ['GET', '/api/v1/staff/exchanges', [FIXTURES.superAdmin, FIXTURES.fullAdmin, FIXTURES.ordersAdmin], [FIXTURES.ordersOnlyAdmin, FIXTURES.catalogAdmin, FIXTURES.marketingAdmin]],
      ['GET', '/api/v1/staff/messages', [FIXTURES.superAdmin, FIXTURES.fullAdmin, FIXTURES.ordersAdmin], [FIXTURES.ordersOnlyAdmin, FIXTURES.catalogAdmin, FIXTURES.marketingAdmin]],
      ['GET', '/api/v1/staff/customers', [FIXTURES.superAdmin, FIXTURES.fullAdmin, FIXTURES.ordersAdmin], [FIXTURES.ordersOnlyAdmin, FIXTURES.catalogAdmin, FIXTURES.marketingAdmin]],
      ['GET', '/api/v1/staff/products', [FIXTURES.superAdmin, FIXTURES.fullAdmin, FIXTURES.catalogAdmin, FIXTURES.catalogWriteAdmin], [FIXTURES.ordersAdmin, FIXTURES.marketingAdmin, FIXTURES.customer]],
      ['GET', '/api/v1/staff/inventory', [FIXTURES.superAdmin, FIXTURES.fullAdmin, FIXTURES.catalogAdmin, FIXTURES.catalogWriteAdmin], [FIXTURES.ordersAdmin, FIXTURES.marketingAdmin]],
      ['POST', '/api/v1/staff/products', [FIXTURES.superAdmin, FIXTURES.fullAdmin, FIXTURES.catalogWriteAdmin], [FIXTURES.catalogAdmin, FIXTURES.ordersAdmin, FIXTURES.marketingAdmin]],
      ['DELETE', '/api/v1/staff/products/:id', [FIXTURES.superAdmin, FIXTURES.fullAdmin, FIXTURES.catalogWriteAdmin], [FIXTURES.catalogAdmin, FIXTURES.ordersAdmin, FIXTURES.marketingAdmin, FIXTURES.customer]],
      ['POST', '/api/v1/staff/products/:id/stock', [FIXTURES.superAdmin, FIXTURES.fullAdmin, FIXTURES.catalogWriteAdmin], [FIXTURES.catalogAdmin, FIXTURES.ordersAdmin, FIXTURES.marketingAdmin]],
      ['GET', '/api/v1/staff/reviews', [FIXTURES.superAdmin, FIXTURES.fullAdmin, FIXTURES.catalogAdmin], [FIXTURES.ordersAdmin, FIXTURES.marketingAdmin]],
      ['DELETE', '/api/v1/staff/reviews/:id', [FIXTURES.superAdmin, FIXTURES.fullAdmin], [FIXTURES.catalogAdmin, FIXTURES.ordersAdmin, FIXTURES.marketingAdmin]],
      ['GET', '/api/v1/staff/marketing/campaigns', [FIXTURES.superAdmin, FIXTURES.fullAdmin, FIXTURES.marketingAdmin, FIXTURES.marketingSenderAdmin], [FIXTURES.ordersAdmin, FIXTURES.catalogAdmin, FIXTURES.customer]],
      ['POST', '/api/v1/staff/marketing/campaigns', [FIXTURES.superAdmin, FIXTURES.fullAdmin, FIXTURES.marketingSenderAdmin], [FIXTURES.marketingAdmin, FIXTURES.ordersAdmin, FIXTURES.catalogAdmin]],
      ['POST', '/api/v1/staff/marketing/campaigns/:id/send', [FIXTURES.superAdmin, FIXTURES.fullAdmin, FIXTURES.marketingSenderAdmin], [FIXTURES.marketingAdmin, FIXTURES.ordersAdmin, FIXTURES.catalogAdmin]],
      ['GET', '/api/v1/staff/marketing/automations', [FIXTURES.superAdmin, FIXTURES.fullAdmin, FIXTURES.marketingAdmin, FIXTURES.marketingSenderAdmin], [FIXTURES.ordersAdmin, FIXTURES.catalogAdmin]],
      ['POST', '/api/v1/staff/marketing/automations/:job/run', [FIXTURES.superAdmin, FIXTURES.fullAdmin, FIXTURES.marketingSenderAdmin], [FIXTURES.marketingAdmin, FIXTURES.ordersAdmin, FIXTURES.catalogAdmin]],
      ['GET', '/api/v1/staff/coupons', [FIXTURES.superAdmin, FIXTURES.fullAdmin, FIXTURES.marketingAdmin], [FIXTURES.ordersAdmin, FIXTURES.catalogAdmin]],
      ['POST', '/api/v1/staff/coupons', [FIXTURES.superAdmin, FIXTURES.fullAdmin], [FIXTURES.marketingAdmin, FIXTURES.ordersAdmin, FIXTURES.catalogAdmin]],
      ['GET', '/api/v1/staff/settings', [FIXTURES.superAdmin, FIXTURES.fullAdmin], [FIXTURES.ordersAdmin, FIXTURES.catalogAdmin, FIXTURES.marketingAdmin]],
      ['PUT', '/api/v1/staff/settings', [FIXTURES.superAdmin, FIXTURES.fullAdmin], [FIXTURES.ordersAdmin, FIXTURES.catalogAdmin, FIXTURES.marketingAdmin]],
      ['GET', '/api/v1/staff/team', [FIXTURES.superAdmin, FIXTURES.fullAdmin], [FIXTURES.ordersAdmin, FIXTURES.catalogAdmin, FIXTURES.marketingAdmin, FIXTURES.customer]],
      ['GET', '/api/v1/staff/analytics/overview', [FIXTURES.superAdmin, FIXTURES.fullAdmin, FIXTURES.ordersAdmin, FIXTURES.catalogAdmin, FIXTURES.marketingAdmin], [FIXTURES.ordersOnlyAdmin, FIXTURES.customer]],
      ['GET', '/api/v1/staff/analytics/admin', [FIXTURES.superAdmin, FIXTURES.fullAdmin], [FIXTURES.ordersAdmin, FIXTURES.catalogAdmin, FIXTURES.marketingAdmin]],
      ['GET', '/api/v1/staff/analytics/sales', [FIXTURES.superAdmin, FIXTURES.fullAdmin, FIXTURES.ordersAdmin], [FIXTURES.catalogAdmin, FIXTURES.marketingAdmin]],
      ['GET', '/api/v1/staff/export/orders', [FIXTURES.superAdmin, FIXTURES.fullAdmin], [FIXTURES.ordersAdmin, FIXTURES.catalogAdmin, FIXTURES.marketingAdmin]],
      ['POST', '/api/v1/assistant/reindex', [FIXTURES.superAdmin, FIXTURES.fullAdmin], [FIXTURES.ordersAdmin, FIXTURES.catalogAdmin, FIXTURES.marketingAdmin, FIXTURES.customer]],
    ];

    for (const [method, routePattern, allowedUsers, deniedUsers] of cases) {
      for (const user of allowedUsers) {
        const status = await runAuthGuardsOnly(method, routePattern, user);
        assert.equal(status, 200, `Expected ${user.name} to be authorized for ${method} ${routePattern}, got ${status}`);
      }
      for (const user of deniedUsers) {
        const status = await runAuthGuardsOnly(method, routePattern, user);
        assert.equal(status, 403, `Expected ${user.name} to be denied for ${method} ${routePattern}, got ${status}`);
      }
      assert.equal(await runAuthGuardsOnly(method, routePattern, null), 401, `Anonymous should get 401 on ${method} ${routePattern}`);
    }
  });
});

describe('A10-SEC-001: super-admin target protection & staff privilege escalation guards (isolated HTTP)', () => {
  let server;
  let baseUrl;
  let originalFindById;
  let originalFindOne;
  let originalExists;
  let originalCountDocuments;
  let originalAuditCreate;
  let targetStore;

  const makeMutableStaffDoc = ({ id, name, email, role, status = 'active', title = '', permissions = [] }) => {
    const _id = oid(id);
    const doc = {
      _id,
      name,
      email,
      role,
      status,
      title,
      permissions: [...permissions],
      password: 'hashed-original-password',
      mustChangePassword: false,
      refreshTokens: [{ hash: 'tok-1' }],
      saveCalls: 0,
      changedPasswordAfter: () => false,
      set(patch) {
        Object.assign(this, patch);
      },
      async save() {
        this.saveCalls += 1;
        return this;
      },
      toJSON() {
        return {
          _id: String(this._id),
          name: this.name,
          email: this.email,
          role: this.role,
          status: this.status,
          title: this.title,
          permissions: this.permissions,
        };
      },
    };
    return doc;
  };

  before(async () => {
    originalFindById = User.findById;
    originalFindOne = User.findOne;
    originalExists = User.exists;
    originalCountDocuments = User.countDocuments;
    originalAuditCreate = AuditLog.create;

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
  });

  beforeEach(() => {
    const superTarget = makeMutableStaffDoc({
      id: '101',
      name: 'Protected Super Admin',
      email: 'super.target@test.local',
      role: ROLES.SUPER_ADMIN,
      title: 'Founder',
    });
    const regularAdminActor = makeMutableStaffDoc({
      id: '102',
      name: 'Regular Store Admin',
      email: 'regular.admin@test.local',
      role: ROLES.ADMIN,
      title: 'Operations',
    });
    const otherAdminTarget = makeMutableStaffDoc({
      id: '103',
      name: 'Other Store Admin',
      email: 'other.admin@test.local',
      role: ROLES.ADMIN,
      title: 'Catalog',
    });
    const scopedTeamAdmin = makeMutableStaffDoc({
      id: '104',
      name: 'Scoped Staff Viewer',
      email: 'scoped.team@test.local',
      role: ROLES.ADMIN,
      permissions: [PERMISSIONS.STAFF_MANAGE],
    });

    targetStore = new Map(
      [superTarget, regularAdminActor, otherAdminTarget, scopedTeamAdmin].map((d) => [String(d._id), d]),
    );

    User.findById = (id) => Promise.resolve(targetStore.get(String(id)) || null);
    User.findOne = (filter) => {
      const doc = targetStore.get(String(filter?._id)) || null;
      const result = doc && (!filter.role?.$in || filter.role.$in.includes(doc.role)) ? doc : null;
      const query = Promise.resolve(result);
      query.select = () => Promise.resolve(result);
      return query;
    };
    User.exists = () => Promise.resolve(false);
    User.countDocuments = () => Promise.resolve(2);
    AuditLog.create = () => Promise.resolve({});
  });

  afterEach(() => {
    User.findById = originalFindById;
    User.findOne = originalFindOne;
    User.exists = originalExists;
    User.countDocuments = originalCountDocuments;
    AuditLog.create = originalAuditCreate;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  const callTeam = async (method, path, actor, body) => {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${signToken(actor)}`,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const json = await res.json();
    return { status: res.status, ...json };
  };

  test('regular admin is denied (403) editing, demoting, blocking, or resetting a real super_admin fixture', async () => {
    const superTarget = targetStore.get(String(oid('101')));
    const regularAdmin = targetStore.get(String(oid('102')));

    const editRes = await callTeam('PUT', `/staff/team/${superTarget._id}`, regularAdmin, {
      name: 'Tampered Name',
      title: 'Demoted',
    });
    assert.equal(editRes.status, 403);

    const demoteRes = await callTeam('PUT', `/staff/team/${superTarget._id}`, regularAdmin, {
      role: ROLES.ADMIN,
    });
    assert.equal(demoteRes.status, 403);

    const blockRes = await callTeam('PUT', `/staff/team/${superTarget._id}`, regularAdmin, {
      status: 'blocked',
    });
    assert.equal(blockRes.status, 403);

    const resetRes = await callTeam('POST', `/staff/team/${superTarget._id}/password`, regularAdmin, {
      password: 'NewPassword123#',
    });
    assert.equal(resetRes.status, 403);

    // Target fixture must remain completely untouched
    assert.equal(superTarget.saveCalls, 0);
    assert.equal(superTarget.role, ROLES.SUPER_ADMIN);
    assert.equal(superTarget.status, 'active');
    assert.equal(superTarget.name, 'Protected Super Admin');
    assert.equal(superTarget.password, 'hashed-original-password');
  });

  test('regular admin cannot modify/reset another admin, create admin/super_admin, or self-escalate permissions', async () => {
    const regularAdmin = targetStore.get(String(oid('102')));
    const otherAdmin = targetStore.get(String(oid('103')));
    const scopedTeamAdmin = targetStore.get(String(oid('104')));

    assert.equal(
      (await callTeam('PUT', `/staff/team/${otherAdmin._id}`, regularAdmin, { title: 'Tampered' })).status,
      403,
    );
    assert.equal(
      (await callTeam('POST', `/staff/team/${otherAdmin._id}/password`, regularAdmin, { password: 'NewPassword123#' })).status,
      403,
    );
    assert.equal(
      (await callTeam('POST', '/staff/team', regularAdmin, {
        name: 'Rogue Admin',
        email: 'rogue@test.local',
        password: 'NewPassword123#',
        role: ROLES.ADMIN,
      })).status,
      403,
    );

    // Scoped admin cannot overwrite their own permissions via self-update
    const selfEscalate = await callTeam('PUT', `/staff/team/${scopedTeamAdmin._id}`, scopedTeamAdmin, {
      permissions: [],
    });
    assert.equal(selfEscalate.status, 403);
    assert.equal(scopedTeamAdmin.saveCalls, 0);
    assert.deepEqual(scopedTeamAdmin.permissions, [PERMISSIONS.STAFF_MANAGE]);
  });

  test('super_admin can legitimately update and reset a regular admin fixture', async () => {
    const superActor = targetStore.get(String(oid('101')));
    const otherAdmin = targetStore.get(String(oid('103')));

    const updateRes = await callTeam('PUT', `/staff/team/${otherAdmin._id}`, superActor, {
      title: 'Lead Catalog Admin',
      permissions: ['products', 'inventory'],
    });
    assert.equal(updateRes.status, 200);
    assert.equal(otherAdmin.title, 'Lead Catalog Admin');
    assert.deepEqual(otherAdmin.permissions, ['products', 'inventory']);
    assert.equal(otherAdmin.saveCalls, 1);

    const resetRes = await callTeam('POST', `/staff/team/${otherAdmin._id}/password`, superActor, {
      password: 'TempPassword123#',
    });
    assert.equal(resetRes.status, 200);
    assert.equal(otherAdmin.mustChangePassword, true);
    assert.equal(otherAdmin.refreshTokens.length, 0);
    assert.equal(otherAdmin.saveCalls, 2);
  });
});
