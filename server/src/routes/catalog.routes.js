import { Router } from 'express';
import { validate } from '../middlewares/validate.middleware.js';
import { protect, authorize } from '../middlewares/auth.middleware.js';
import { OWNER_ROLES, INVENTORY_ROLES, PERMISSIONS } from '../constants/roles.js';
import { idParams, slugParams } from '../validators/common.js';
import * as v from '../validators/product.validator.js';
import * as ctrl from '../controllers/catalog.controller.js';

const router = Router();
const catalogRead = [protect, authorize(OWNER_ROLES, 'products', 'inventory', PERMISSIONS.PRODUCTS_MANAGE)];
const inventoryRead = [protect, authorize(OWNER_ROLES, 'products', 'inventory', PERMISSIONS.INVENTORY_ADJUST)];
const owner = [protect, authorize(OWNER_ROLES, PERMISSIONS.PRODUCTS_MANAGE)];

// ---- Public ---------------------------------------------------------
router.get('/products', validate({ query: v.listQuery }), ctrl.listProducts);
router.get('/products/facets', validate({ query: v.facetQuery }), ctrl.facets);
router.get('/products/:slug', validate({ params: slugParams }), ctrl.getProduct);
router.get('/products/:slug/related', validate({ params: slugParams }), ctrl.relatedProducts);
router.get('/categories', ctrl.listCategories);

// ---- Staff (read) -----------------------------------------------------
router.get('/staff/products', ...catalogRead, validate({ query: v.adminListQuery }), ctrl.adminList);
router.get('/staff/products/:id', ...catalogRead, validate({ params: idParams }), ctrl.adminGet);
router.get('/staff/inventory', ...inventoryRead, validate({ query: v.inventoryQuery }), ctrl.inventory);
router.get('/staff/products/:id/stock-history', ...inventoryRead, validate({ params: idParams }), ctrl.stockHistory);
router.get('/staff/categories', ...catalogRead, ctrl.adminCategories);

// ---- Owner (write) -----------------------------------------------------
router.post('/staff/products', ...owner, validate({ body: v.productBody }), ctrl.createProduct);
router.put(
  '/staff/products/:id',
  ...owner,
  validate({ params: idParams, body: v.productUpdateBody }),
  ctrl.updateProduct,
);
router.post('/staff/products/:id/archive', ...owner, validate({ params: idParams }), ctrl.archiveProduct);
router.post('/staff/products/:id/restore', ...owner, validate({ params: idParams }), ctrl.restoreProduct);
router.delete('/staff/products/:id', ...owner, validate({ params: idParams }), ctrl.deleteProduct);
router.post(
  '/staff/products/:id/stock',
  protect,
  authorize(INVENTORY_ROLES, PERMISSIONS.INVENTORY_ADJUST),
  validate({ params: idParams, body: v.stockBody }),
  ctrl.adjustStock,
);

router.post('/staff/categories', ...owner, validate({ body: v.categoryBody }), ctrl.createCategory);
router.put(
  '/staff/categories/:id',
  ...owner,
  validate({ params: idParams, body: v.categoryBody.partial() }),
  ctrl.updateCategory,
);
router.delete('/staff/categories/:id', ...owner, validate({ params: idParams }), ctrl.deleteCategory);

export default router;
