import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import React from 'react';
import { renderToString } from 'react-dom/server';

const vite = await createServer({
  configFile: 'client/vite.config.js',
  root: 'client',
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
});
after(() => vite.close());

const { api } = await vite.ssrLoadModule('/src/lib/api.js');
const { Badge } = await vite.ssrLoadModule('/src/components/ui/Display.jsx');
const { Tabs } = await vite.ssrLoadModule('/src/components/ui/Data.jsx');
const {
  PRODUCT_STATUS,
  PRODUCT_STATUS_TABS,
  canDeleteProduct,
  createStaffProduct,
  deleteStaffProduct,
  formatDeleteProductError,
  getProductStatusBadge,
  listStaffProducts,
  normalizeProductPayloadStatus,
  resolveProductStatus,
  updateStaffProduct,
} = await vite.ssrLoadModule('/src/features/products/catalogApi.js');
const { DeleteProductDialogBody } = await vite.ssrLoadModule(
  '/src/features/products/components/DeleteProductDialogBody.jsx'
);

test('product status resolution, badge metadata, and payload sync distinguish draft from archived', () => {
  assert.equal(resolveProductStatus({ status: 'draft', isActive: false }), PRODUCT_STATUS.DRAFT);
  assert.equal(resolveProductStatus({ status: 'active', isActive: true }), PRODUCT_STATUS.ACTIVE);
  assert.equal(resolveProductStatus({ status: 'archived', isActive: false }), PRODUCT_STATUS.ARCHIVED);
  assert.equal(resolveProductStatus({ isActive: false }), PRODUCT_STATUS.ARCHIVED);
  assert.equal(resolveProductStatus({ isActive: true }), PRODUCT_STATUS.ACTIVE);

  assert.deepEqual(getProductStatusBadge({ status: 'draft', isActive: false }), {
    status: 'draft',
    label: 'Draft',
    tone: 'caramel',
  });
  assert.deepEqual(getProductStatusBadge({ status: 'active', isActive: true }), {
    status: 'active',
    label: 'Active',
    tone: 'success',
  });
  assert.deepEqual(getProductStatusBadge({ status: 'archived', isActive: false }), {
    status: 'archived',
    label: 'Archived',
    tone: 'neutral',
  });

  assert.deepEqual(normalizeProductPayloadStatus('draft'), { status: 'draft', isActive: false });
  assert.deepEqual(normalizeProductPayloadStatus('active'), { status: 'active', isActive: true });
  assert.deepEqual(normalizeProductPayloadStatus('archived'), { status: 'archived', isActive: false });

  assert.deepEqual(
    PRODUCT_STATUS_TABS.map((t) => t.value),
    ['', 'active', 'draft', 'archived']
  );

  const tabsHtml = renderToString(
    React.createElement(Tabs, {
      tabs: PRODUCT_STATUS_TABS,
      value: 'draft',
      onChange: () => {},
      label: 'Product status',
    })
  );
  assert.match(tabsHtml, /role="tab"[^>]*aria-selected="true"[^>]*>Draft</);

  const draftBadge = getProductStatusBadge({ status: 'draft' });
  const archivedBadge = getProductStatusBadge({ status: 'archived' });
  const draftBadgeHtml = renderToString(
    React.createElement(Badge, { tone: draftBadge.tone }, draftBadge.label)
  );
  const archivedBadgeHtml = renderToString(
    React.createElement(Badge, { tone: archivedBadge.tone }, archivedBadge.label)
  );
  assert.match(draftBadgeHtml, /bg-caramel-light/);
  assert.match(draftBadgeHtml, />Draft</);
  assert.match(archivedBadgeHtml, />Archived</);
  assert.notEqual(draftBadge.tone, archivedBadge.tone);
});

test('catalog API client forwards status filter params and executes create/update/delete contracts', async () => {
  const requests = [];
  const originalAdapter = api.defaults.adapter;
  api.defaults.adapter = async (config) => {
    requests.push({
      method: config.method?.toUpperCase(),
      url: config.url,
      params: config.params,
      data: typeof config.data === 'string' ? JSON.parse(config.data) : config.data,
    });
    return {
      config,
      status: 200,
      statusText: 'OK',
      headers: {},
      data: { success: true, data: { _id: 'prod-1', status: 'draft' }, message: 'OK' },
    };
  };

  try {
    await listStaffProducts({ status: 'draft', lowStock: true, q: 'glome', page: 2, limit: 12 });
    await listStaffProducts({ status: '', page: 1, limit: 12 });
    await createStaffProduct({ name: 'Draft Runner', ...normalizeProductPayloadStatus('draft') });
    await updateStaffProduct('prod-1', { name: 'Published Runner', ...normalizeProductPayloadStatus('active') });
    await deleteStaffProduct('prod-1');

    assert.equal(requests.length, 5);
    assert.deepEqual(requests[0], {
      method: 'GET',
      url: '/staff/products',
      params: {
        status: 'draft',
        lowStock: true,
        q: 'glome',
        category: undefined,
        trending: undefined,
        featured: undefined,
        page: 2,
        limit: 12,
      },
      data: undefined,
    });
    assert.equal(requests[1].params.status, undefined);
    assert.equal(requests[2].method, 'POST');
    assert.equal(requests[2].url, '/staff/products');
    assert.deepEqual(requests[2].data, { name: 'Draft Runner', status: 'draft', isActive: false });
    assert.equal(requests[3].method, 'PUT');
    assert.equal(requests[3].url, '/staff/products/prod-1');
    assert.deepEqual(requests[3].data, { name: 'Published Runner', status: 'active', isActive: true });
    assert.equal(requests[4].method, 'DELETE');
    assert.equal(requests[4].url, '/staff/products/prod-1');
  } finally {
    api.defaults.adapter = originalAdapter;
  }
});

test('safe delete eligibility and 409 conflict surfacing in confirmation dialog body', () => {
  assert.equal(canDeleteProduct({ status: 'draft', isActive: false }), true);
  assert.equal(canDeleteProduct({ status: 'archived', isActive: false }), true);
  assert.equal(canDeleteProduct({ isActive: false }), true);
  assert.equal(canDeleteProduct({ status: 'active', isActive: true }), false);

  const conflictMessage =
    'Cannot delete a product that is referenced by existing orders. Keep it archived instead.';
  const conflictError = formatDeleteProductError({
    response: { status: 409, data: { message: conflictMessage } },
  });
  assert.deepEqual(conflictError, {
    isConflict: true,
    status: 409,
    message: conflictMessage,
  });

  const networkError = formatDeleteProductError(new Error('Network Error'));
  assert.deepEqual(networkError, {
    isConflict: false,
    status: null,
    message: 'Network Error',
  });

  const draftHtml = renderToString(
    React.createElement(DeleteProductDialogBody, {
      product: { _id: 'p-draft', name: 'Draft Loafer', status: 'draft' },
      error: null,
    })
  );
  assert.match(draftHtml, /draft has not been published/i);
  assert.doesNotMatch(draftHtml, /role="alert"/);

  const conflictHtml = renderToString(
    React.createElement(DeleteProductDialogBody, {
      product: { _id: 'p-arch', name: 'Archived Runner', status: 'archived' },
      error: conflictError,
    })
  );
  assert.match(conflictHtml, /role="alert"/);
  assert.match(conflictHtml, /Cannot delete a product that is referenced by existing orders/);
});
