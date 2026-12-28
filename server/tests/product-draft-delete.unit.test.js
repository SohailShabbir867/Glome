// Isolated unit & HTTP route tests for A08-FUNC-002 (Draft product status)
// and A08-FUNC-003 (safe DELETE /api/v1/staff/products/:id).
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
const { PRODUCT_STATUS } = await import('../src/constants/index.js');
const { ROLES, PERMISSIONS } = await import('../src/constants/roles.js');
const { adminListQuery, productBody, productUpdateBody } = await import('../src/validators/product.validator.js');
const { Product } = await import('../src/models/Product.model.js');
const { Order } = await import('../src/models/Order.model.js');
const { StockMovement } = await import('../src/models/StockMovement.model.js');
const { Review } = await import('../src/models/Review.model.js');
const { Cart } = await import('../src/models/Cart.model.js');
const { User } = await import('../src/models/User.model.js');
const { AuditLog } = await import('../src/models/AuditLog.model.js');
const productService = await import('../src/services/product.service.js');
const { default: app } = await import('../src/app.js');

const oid = (hexSuffix) => new mongoose.Types.ObjectId(hexSuffix.padStart(24, '0'));

const sampleProductPayload = () => ({
  name: 'QA Draft Runner',
  description: 'A draft sneaker used for isolated unit tests.',
  category: String(oid('200')),
  price: 95,
  images: [{ url: '/uploads/draft-shoe.png' }],
  variants: [{ sku: 'DRF-001', size: '42', color: { name: 'Black' }, stock: 5 }],
});

const signToken = (user) =>
  jwt.sign({ sub: String(user._id), role: user.role }, env.JWT_ACCESS_SECRET, { expiresIn: '15m' });

const makeUserFixture = ({ id, role, permissions = [] }) => ({
  _id: oid(id),
  name: `User ${id}`,
  email: `u${id}@test.local`,
  role,
  status: 'active',
  permissions,
  changedPasswordAfter: () => false,
});

describe('A08-FUNC-002: Draft product status validators, sync, and storefront filtering', () => {
  test('validators accept draft, active, and archived statuses and reject unknown values', () => {
    for (const status of ['draft', 'active', 'archived']) {
      assert.equal(adminListQuery.safeParse({ status }).success, true, `adminListQuery should accept ${status}`);
      assert.equal(
        productBody.safeParse({ ...sampleProductPayload(), status }).success,
        true,
        `productBody should accept ${status}`,
      );
      assert.equal(
        productUpdateBody.safeParse({ status }).success,
        true,
        `productUpdateBody should accept ${status}`,
      );
    }

    assert.equal(adminListQuery.safeParse({ status: 'deleted' }).success, false);
    assert.equal(productBody.safeParse({ ...sampleProductPayload(), status: 'pending' }).success, false);
    assert.equal(productUpdateBody.safeParse({ status: 'invalid' }).success, false);
  });

  test('normalizeProductStatusInput and resolveProductStatus stay backward-compatible with isActive', () => {
    // Explicit draft forces isActive: false even if legacy form sent isActive: true
    assert.deepEqual(
      productService.normalizeProductStatusInput({ status: 'draft', isActive: true }),
      { status: 'draft', isActive: false },
    );

    // Explicit archived forces isActive: false
    assert.deepEqual(
      productService.normalizeProductStatusInput({ status: 'archived' }),
      { status: 'archived', isActive: false },
    );

    // Explicit active forces isActive: true
    assert.deepEqual(
      productService.normalizeProductStatusInput({ status: 'active', isActive: false }),
      { status: 'active', isActive: true },
    );

    // Legacy create with only isActive: false maps to archived
    assert.deepEqual(
      productService.normalizeProductStatusInput({ isActive: false }),
      { status: 'archived', isActive: false },
    );

    // Legacy create with neither status nor isActive defaults to active
    assert.deepEqual(
      productService.normalizeProductStatusInput({ name: 'Default Shoe' }),
      { name: 'Default Shoe', status: 'active', isActive: true },
    );

    // Partial update without status/isActive preserves existing draft status
    assert.deepEqual(
      productService.normalizeProductStatusInput({ name: 'Renamed' }, { status: 'draft', isActive: false }),
      { name: 'Renamed' },
    );

    // Legacy partial update sending isActive: false on an existing draft keeps draft
    assert.deepEqual(
      productService.normalizeProductStatusInput({ isActive: false }, { status: 'draft', isActive: false }),
      { isActive: false, status: 'draft' },
    );

    // Legacy partial update sending isActive: true publishes a draft to active
    assert.deepEqual(
      productService.normalizeProductStatusInput({ isActive: true }, { status: 'draft', isActive: false }),
      { isActive: true, status: 'active' },
    );

    // Legacy DB docs without `status` field resolve cleanly
    assert.equal(productService.resolveProductStatus({ isActive: true }), 'active');
    assert.equal(productService.resolveProductStatus({ isActive: false }), 'archived');
    assert.equal(productService.resolveProductStatus({ status: 'draft', isActive: false }), 'draft');
  });

  test('Product schema pre-validate hook keeps status and isActive synchronized on new and updated docs', async () => {
    const originalExists = Product.exists;
    Product.exists = () => Promise.resolve(false);
    try {
      const draftDoc = new Product({ ...sampleProductPayload(), status: PRODUCT_STATUS.DRAFT, isActive: true });
      await draftDoc.validate();
      assert.equal(draftDoc.status, 'draft');
      assert.equal(draftDoc.isActive, false);

      const legacyInactiveDoc = new Product({ ...sampleProductPayload(), isActive: false });
      await legacyInactiveDoc.validate();
      assert.equal(legacyInactiveDoc.status, 'archived');
      assert.equal(legacyInactiveDoc.isActive, false);

      const defaultDoc = new Product(sampleProductPayload());
      await defaultDoc.validate();
      assert.equal(defaultDoc.status, 'active');
      assert.equal(defaultDoc.isActive, true);

      // Simulate persisted draft doc updated to active via status
      draftDoc.$isNew = false;
      draftDoc.set({ status: PRODUCT_STATUS.ACTIVE });
      await draftDoc.validate();
      assert.equal(draftDoc.status, 'active');
      assert.equal(draftDoc.isActive, true);
    } finally {
      Product.exists = originalExists;
    }
  });

  test('adminListProducts separates draft, active, and archived filters and preserves search query', async () => {
    const originalFind = Product.find;
    const originalCount = Product.countDocuments;
    const capturedFilters = [];

    Product.find = (filter) => {
      capturedFilters.push(filter);
      return {
        sort: () => ({
          skip: () => ({
            limit: () => ({
              populate: () => ({
                lean: () =>
                  Promise.resolve([
                    { _id: oid('301'), name: 'Draft Item', price: 50, discountPercent: 0, status: 'draft', isActive: false, variants: [] },
                    { _id: oid('302'), name: 'Legacy Archived', price: 60, discountPercent: 0, isActive: false, variants: [] },
                  ]),
              }),
            }),
          }),
        }),
      };
    };
    Product.countDocuments = () => Promise.resolve(2);

    try {
      const draftRes = await productService.adminListProducts({ page: 1, limit: 20, status: 'draft' });
      assert.deepEqual(capturedFilters[0], { status: 'draft' });
      assert.equal(draftRes.items[0].status, 'draft');
      assert.equal(draftRes.items[0].isActive, false);
      assert.equal(draftRes.items[1].status, 'archived');
      assert.equal(draftRes.items[1].isActive, false);

      await productService.adminListProducts({ page: 1, limit: 20, status: 'archived', q: 'runner' });
      assert.equal(Array.isArray(capturedFilters[1].$and), true);
      assert.equal(capturedFilters[1].$and.length, 2);
      assert.deepEqual(capturedFilters[1].$and[1], {
        $or: [{ status: 'archived' }, { status: { $exists: false }, isActive: false }],
      });

      await productService.adminListProducts({ page: 1, limit: 20, status: 'active' });
      assert.deepEqual(capturedFilters[2], {
        $or: [{ status: 'active' }, { status: { $exists: false }, isActive: true }],
      });
    } finally {
      Product.find = originalFind;
      Product.countDocuments = originalCount;
    }
  });

  test('storefront queries exclude both draft and archived products while archive/restore sync status', async () => {
    const originalAggregate = Product.aggregate;
    const originalFindOne = Product.findOne;
    const originalFindByIdAndUpdate = Product.findByIdAndUpdate;
    let aggregateMatch = null;
    let slugQuery = null;
    const updates = [];

    Product.aggregate = (pipeline) => {
      aggregateMatch = pipeline[0].$match;
      return Promise.resolve([{ items: [], total: [] }]);
    };
    Product.findOne = (query) => {
      slugQuery = query;
      return {
        populate: () => ({
          select: () => ({
            lean: () => Promise.resolve(null),
          }),
        }),
      };
    };
    Product.findByIdAndUpdate = (id, update) => {
      updates.push({ id, update });
      return Promise.resolve({ _id: id, ...update });
    };

    try {
      await productService.listProducts({ page: 1, limit: 12 });
      assert.equal(aggregateMatch.isActive, true);
      assert.deepEqual(aggregateMatch.status, { $nin: ['draft', 'archived'] });

      await assert.rejects(() => productService.getProductBySlug('draft-shoe'), (err) => err.statusCode === 404);
      assert.equal(slugQuery.slug, 'draft-shoe');
      assert.equal(slugQuery.isActive, true);
      assert.deepEqual(slugQuery.status, { $nin: ['draft', 'archived'] });

      await productService.archiveProduct(oid('401'));
      assert.deepEqual(updates[0].update, { status: 'archived', isActive: false });

      await productService.restoreProduct(oid('401'));
      assert.deepEqual(updates[1].update, { status: 'active', isActive: true });
    } finally {
      Product.aggregate = originalAggregate;
      Product.findOne = originalFindOne;
      Product.findByIdAndUpdate = originalFindByIdAndUpdate;
    }
  });
});

describe('A08-FUNC-003: safe DELETE /api/v1/staff/products/:id (isolated HTTP & service policy)', () => {
  let server;
  let baseUrl;
  let originals;
  let productStore;
  let orderProductIds;
  let cleanupCalls;
  let auditEntries;

  const actors = {
    superAdmin: makeUserFixture({ id: '501', role: ROLES.SUPER_ADMIN }),
    fullAdmin: makeUserFixture({ id: '502', role: ROLES.ADMIN, permissions: [] }),
    catalogWriteAdmin: makeUserFixture({ id: '503', role: ROLES.ADMIN, permissions: ['products', PERMISSIONS.PRODUCTS_MANAGE] }),
    catalogReadOnlyAdmin: makeUserFixture({ id: '504', role: ROLES.ADMIN, permissions: ['products', 'inventory'] }),
    ordersAdmin: makeUserFixture({ id: '505', role: ROLES.ADMIN, permissions: ['orders'] }),
    customer: makeUserFixture({ id: '506', role: ROLES.CUSTOMER }),
  };
  const actorById = new Map(Object.values(actors).map((u) => [String(u._id), u]));

  before(async () => {
    originals = {
      UserFindById: User.findById,
      UserUpdateMany: User.updateMany,
      ProductFindById: Product.findById,
      ProductFindOneAndDelete: Product.findOneAndDelete,
      OrderExists: Order.exists,
      StockDeleteMany: StockMovement.deleteMany,
      ReviewDeleteMany: Review.deleteMany,
      CartUpdateMany: Cart.updateMany,
      AuditCreate: AuditLog.create,
    };

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
  });

  beforeEach(() => {
    cleanupCalls = [];
    auditEntries = [];
    orderProductIds = new Set([String(oid('604'))]);

    productStore = new Map(
      [
        { _id: oid('601'), name: 'Active Shoe', slug: 'active-shoe', status: 'active', isActive: true },
        { _id: oid('602'), name: 'Draft Shoe', slug: 'draft-shoe', status: 'draft', isActive: false },
        { _id: oid('603'), name: 'Archived Shoe', slug: 'archived-shoe', status: 'archived', isActive: false },
        { _id: oid('604'), name: 'Ordered Archived Shoe', slug: 'ordered-archived-shoe', status: 'archived', isActive: false },
        { _id: oid('605'), name: 'Legacy Archived Shoe', slug: 'legacy-archived-shoe', isActive: false },
      ].map((p) => [String(p._id), p]),
    );

    User.findById = (id) => Promise.resolve(actorById.get(String(id)) || null);
    Product.findById = (id) => ({
      lean: () => Promise.resolve(productStore.get(String(id)) || null),
    });
    Order.exists = (filter) => Promise.resolve(orderProductIds.has(String(filter['items.product'])));
    Product.findOneAndDelete = (filter) => ({
      lean: () => {
        const doc = productStore.get(String(filter._id));
        if (!doc) return Promise.resolve(null);
        const status = productService.resolveProductStatus(doc);
        if (status === 'active') return Promise.resolve(null);
        productStore.delete(String(filter._id));
        return Promise.resolve(doc);
      },
    });
    StockMovement.deleteMany = (q) => {
      cleanupCalls.push(['StockMovement.deleteMany', String(q.product)]);
      return Promise.resolve({ deletedCount: 1 });
    };
    Review.deleteMany = (q) => {
      cleanupCalls.push(['Review.deleteMany', String(q.product)]);
      return Promise.resolve({ deletedCount: 0 });
    };
    Cart.updateMany = (q) => {
      cleanupCalls.push(['Cart.updateMany', String(q['items.product'])]);
      return Promise.resolve({ modifiedCount: 0 });
    };
    User.updateMany = (q) => {
      cleanupCalls.push(['User.updateMany', String(q.wishlist)]);
      return Promise.resolve({ modifiedCount: 0 });
    };
    AuditLog.create = (entry) => {
      auditEntries.push(entry);
      return Promise.resolve(entry);
    };
  });

  afterEach(() => {
    User.findById = originals.UserFindById;
    User.updateMany = originals.UserUpdateMany;
    Product.findById = originals.ProductFindById;
    Product.findOneAndDelete = originals.ProductFindOneAndDelete;
    Order.exists = originals.OrderExists;
    StockMovement.deleteMany = originals.StockDeleteMany;
    Review.deleteMany = originals.ReviewDeleteMany;
    Cart.updateMany = originals.CartUpdateMany;
    AuditLog.create = originals.AuditCreate;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  const del = async (id, actor) => {
    const res = await fetch(`${baseUrl}/staff/products/${id}`, {
      method: 'DELETE',
      headers: actor ? { authorization: `Bearer ${signToken(actor)}` } : {},
    });
    const json = await res.json();
    return { status: res.status, ...json };
  };

  test('enforces authentication, products.manage RBAC, and ObjectId validation', async () => {
    const draftId = String(oid('602'));
    assert.equal((await del(draftId, null)).status, 401);
    assert.equal((await del(draftId, actors.customer)).status, 403);
    assert.equal((await del(draftId, actors.ordersAdmin)).status, 403);
    assert.equal((await del(draftId, actors.catalogReadOnlyAdmin)).status, 403);
    assert.equal((await del('not-an-object-id', actors.catalogWriteAdmin)).status, 400);
    assert.equal(productStore.has(draftId), true);
  });

  test('returns 404 for unknown product, 409 for active product, and 409 for order-referenced product', async () => {
    const missingRes = await del(String(oid('999')), actors.catalogWriteAdmin);
    assert.equal(missingRes.status, 404);

    const activeId = String(oid('601'));
    const activeRes = await del(activeId, actors.catalogWriteAdmin);
    assert.equal(activeRes.status, 409);
    assert.match(activeRes.message, /archive/i);
    assert.equal(productStore.has(activeId), true);

    const orderedId = String(oid('604'));
    const orderedRes = await del(orderedId, actors.superAdmin);
    assert.equal(orderedRes.status, 409);
    assert.match(orderedRes.message, /order/i);
    assert.equal(productStore.has(orderedId), true);
    assert.equal(cleanupCalls.length, 0);
  });

  test('safely deletes draft, archived, and legacy archived products with no orders and records audit trail', async () => {
    // 1. Draft product deleted by catalogWriteAdmin
    const draftId = String(oid('602'));
    const draftRes = await del(draftId, actors.catalogWriteAdmin);
    assert.equal(draftRes.status, 200);
    assert.equal(draftRes.data.status, 'draft');
    assert.equal(draftRes.data.slug, 'draft-shoe');
    assert.equal(productStore.has(draftId), false);
    assert.equal(cleanupCalls.length, 4);
    assert.equal(auditEntries[0].action, 'product.delete');

    // 2. Archived product deleted by fullAdmin
    const archivedId = String(oid('603'));
    const archivedRes = await del(archivedId, actors.fullAdmin);
    assert.equal(archivedRes.status, 200);
    assert.equal(archivedRes.data.status, 'archived');
    assert.equal(productStore.has(archivedId), false);

    // 3. Legacy archived doc (no `status` field, `isActive: false`) deleted by superAdmin
    const legacyId = String(oid('605'));
    const legacyRes = await del(legacyId, actors.superAdmin);
    assert.equal(legacyRes.status, 200);
    assert.equal(legacyRes.data.status, 'archived');
    assert.equal(productStore.has(legacyId), false);
  });
});
