import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { validate } from '../middlewares/validate.middleware.js';
import { protect, authorize, optionalAuth } from '../middlewares/auth.middleware.js';
import { OWNER_ROLES, PERMISSIONS } from '../constants/roles.js';
import { idParams } from '../validators/common.js';
import * as v from '../validators/order.validator.js';
import * as ctrl from '../controllers/order.controller.js';

const router = Router();
const staff = [protect, authorize(OWNER_ROLES, 'orders')];
const canAssign = [protect, authorize(OWNER_ROLES, PERMISSIONS.ORDERS_ASSIGN)];
const canRecordPayment = [protect, authorize(OWNER_ROLES, PERMISSIONS.PAYMENTS_RECORD)];
const canRefund = [protect, authorize(OWNER_ROLES, PERMISSIONS.ORDERS_REFUND)];
const couponsRead = [protect, authorize(OWNER_ROLES, 'discounts', PERMISSIONS.COUPONS_MANAGE)];
const ownerCoupons = [protect, authorize(OWNER_ROLES, PERMISSIONS.COUPONS_MANAGE)];

const orderPlaceLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 1000 : 15,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many orders placed from this address. Please try again later.' },
});

// ---- Customer ---------------------------------------------------------
router.post('/orders/quote', protect, validate({ body: v.quoteBody }), ctrl.quote);
router.post('/orders', orderPlaceLimiter, protect, validate({ body: v.placeOrderBody }), ctrl.placeOrder);
// Resume the reserved order rather than creating another one on a checkout retry.
router.post('/orders/mine/:id/checkout', orderPlaceLimiter, protect, validate({ params: idParams }), ctrl.cardCheckout);
router.get('/orders/mine', protect, validate({ query: v.myOrdersQuery }), ctrl.myOrders);
router.get('/orders/mine/:id', protect, validate({ params: idParams }), ctrl.myOrder);
router.post(
  '/orders/mine/:id/cancel',
  protect,
  validate({ params: idParams, body: v.cancelBody }),
  ctrl.cancelMine,
);
router.post('/coupons/validate', optionalAuth, validate({ body: v.couponValidateBody }), ctrl.validateCoupon);

// ---- Staff: sales and admin ----------------------------------------------
router.get('/staff/orders', ...staff, validate({ query: v.staffOrdersQuery }), ctrl.listOrders);
router.get('/staff/orders/status-counts', ...staff, ctrl.statusCounts);
router.get('/staff/orders/:id', ...staff, validate({ params: idParams }), ctrl.getOrder);
router.post(
  '/staff/orders/:id/status',
  ...staff,
  validate({ params: idParams, body: v.statusBody }),
  ctrl.changeStatus,
);
router.patch(
  '/staff/orders/:id/status',
  ...staff,
  validate({ params: idParams, body: v.statusBody }),
  ctrl.changeStatus,
);
router.post('/staff/orders/:id/claim', ...staff, validate({ params: idParams }), ctrl.claim);
router.put(
  '/staff/orders/:id/note',
  ...staff,
  validate({ params: idParams, body: v.noteBody }),
  ctrl.updateNote,
);
router.post(
  '/staff/orders/:id/paid',
  ...canRecordPayment,
  validate({ params: idParams, body: v.paidBody }),
  ctrl.markPaid,
);
router.post(
  '/staff/orders/:id/refund',
  ...canRefund,
  validate({ params: idParams, body: v.refundBody }),
  ctrl.refund,
);

// ---- Reassignment & Coupons --------------------------------------------------------------------
router.post(
  '/staff/orders/:id/assign',
  ...canAssign,
  validate({ params: idParams, body: v.assignBody }),
  ctrl.assign,
);
router.get('/staff/coupons', ...couponsRead, ctrl.listCoupons);
router.post('/staff/coupons', ...ownerCoupons, validate({ body: v.couponBody }), ctrl.createCoupon);
router.put(
  '/staff/coupons/:id',
  ...ownerCoupons,
  validate({ params: idParams, body: v.couponUpdateBody }),
  ctrl.updateCoupon,
);
router.delete('/staff/coupons/:id', ...ownerCoupons, validate({ params: idParams }), ctrl.deleteCoupon);

export default router;
