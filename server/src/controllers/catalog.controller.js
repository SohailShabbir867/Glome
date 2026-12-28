import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import * as products from '../services/product.service.js';
import * as categories from '../services/category.service.js';
import { audit } from '../services/audit.service.js';
import { notifyIfLowStock } from '../services/stockAlert.service.js';
import { OWNER_ROLES } from '../constants/roles.js';

// ---- Public storefront -------------------------------------------------
export const listProducts = asyncHandler(async (req, res) => {
  const { items, meta } = await products.listProducts(req.validated.query);
  return sendSuccess(res, { data: items, meta });
});

export const facets = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await products.getFacets(req.validated.query) }),
);

export const getProduct = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await products.getProductBySlug(req.params.slug) }),
);

export const relatedProducts = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await products.getRelated(req.params.slug) }),
);

export const listCategories = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await categories.listCategories() }),
);

// ---- Staff: products ---------------------------------------------------
export const adminList = asyncHandler(async (req, res) => {
  const { items, meta } = await products.adminListProducts(req.validated.query);
  if (!OWNER_ROLES.includes(req.user?.role)) {
    items.forEach((p) => {
      delete p.costPrice;
    });
  }
  return sendSuccess(res, { data: items, meta });
});

export const adminGet = asyncHandler(async (req, res) => {
  const product = await products.getProductById(req.params.id);
  if (!OWNER_ROLES.includes(req.user?.role)) {
    delete product.costPrice;
  }
  return sendSuccess(res, { data: product });
});

export const createProduct = asyncHandler(async (req, res) => {
  const product = await products.createProduct(req.validated.body, req.user._id);
  await audit(req, { action: 'product.create', entity: 'Product', entityId: product._id, summary: product.name });
  return sendSuccess(res, { statusCode: 201, message: 'Product created', data: product });
});

export const updateProduct = asyncHandler(async (req, res) => {
  const product = await products.updateProduct(req.params.id, req.validated.body, req.user?._id);
  await audit(req, { action: 'product.update', entity: 'Product', entityId: product._id, summary: product.name });
  return sendSuccess(res, { message: 'Product updated', data: product });
});

export const archiveProduct = asyncHandler(async (req, res) => {
  const product = await products.archiveProduct(req.params.id);
  await audit(req, { action: 'product.archive', entity: 'Product', entityId: product._id, summary: product.name });
  return sendSuccess(res, { message: 'Product archived', data: product });
});

export const restoreProduct = asyncHandler(async (req, res) => {
  const product = await products.restoreProduct(req.params.id);
  await audit(req, { action: 'product.restore', entity: 'Product', entityId: product._id, summary: product.name });
  return sendSuccess(res, { message: 'Product restored', data: product });
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const deleted = await products.deleteProduct(req.params.id);
  await audit(req, {
    action: 'product.delete',
    entity: 'Product',
    entityId: deleted._id,
    summary: `${deleted.name} (${deleted.status})`,
  });
  return sendSuccess(res, {
    message: 'Product deleted',
    data: { _id: deleted._id, slug: deleted.slug, status: deleted.status },
  });
});

// ---- Staff: inventory ----------------------------------------------------
export const inventory = asyncHandler(async (req, res) => {
  const { items, meta } = await products.inventoryRows(req.validated.query);
  return sendSuccess(res, { data: items, meta });
});

export const adjustStock = asyncHandler(async (req, res) => {
  const { variantId, delta, set, reason, note } = req.validated.body;
  const product = await products.adjustStock({
    productId: req.params.id,
    variantId,
    delta,
    set,
    reason,
    note,
    userId: req.user._id,
  });
  await audit(req, {
    action: 'stock.adjust',
    entity: 'Product',
    entityId: product._id,
    summary: `${product.name}: ${set !== undefined ? `set to ${set}` : `${delta > 0 ? '+' : ''}${delta}`}`,
  });
  notifyIfLowStock(product).catch(() => {});
  return sendSuccess(res, { message: 'Stock updated', data: product });
});

export const stockHistory = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await products.stockHistory(req.params.id) }),
);

// ---- Staff: categories ---------------------------------------------------
export const adminCategories = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await categories.listCategories({ includeInactive: true }) }),
);

export const createCategory = asyncHandler(async (req, res) => {
  const category = await categories.createCategory(req.validated.body);
  await audit(req, { action: 'category.create', entity: 'Category', entityId: category._id, summary: category.name });
  return sendSuccess(res, { statusCode: 201, message: 'Category created', data: category });
});

export const updateCategory = asyncHandler(async (req, res) => {
  const category = await categories.updateCategory(req.params.id, req.validated.body);
  return sendSuccess(res, { message: 'Category updated', data: category });
});

export const deleteCategory = asyncHandler(async (req, res) => {
  await categories.deleteCategory(req.params.id);
  await audit(req, { action: 'category.delete', entity: 'Category', entityId: req.params.id });
  return sendSuccess(res, { message: 'Category deleted' });
});
