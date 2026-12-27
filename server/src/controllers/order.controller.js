import { startCheckout } from '../services/stripe.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import * as orders from '../services/order.service.js';
import * as coupons from '../services/coupon.service.js';
import { audit } from '../services/audit.service.js';
import { User } from '../models/User.model.js';

// ---- Customer ------------------------------------------------------------------------
export const quote = asyncHandler(async (req, res) => {
  const q = await orders.quoteOrder({ ...req.validated.body, userId: req.user._id });
  return sendSuccess(res, {
    data: {
      subtotal: q.subtotal,
      discount: q.discount,
      shippingFee: q.shippingFee,
      tax: q.tax,
      total: q.total,
      couponCode: q.coupon?.code,
      couponError: q.couponError,
      freeShippingThreshold: q.settings.shipping.freeShippingThreshold,
    },
  });
});

export const placeOrder = asyncHandler(async (req, res) => {
  const body = req.validated.body;
  const idempotencyKey = req.headers['idempotency-key'] || body.idempotencyKey;
  const order = await orders.placeOrder(req.user, { ...body, idempotencyKey });

  if (body.saveAddress && body.address) {
    await User.updateOne(
      { _id: req.user._id },
      { $push: { addresses: { ...body.address, isDefault: req.user.addresses.length === 0 } } },
    );
  }
  return sendSuccess(res, { statusCode: 201, message: 'Order placed', data: order });
});

// Session creation is scoped to the signed-in owner and the saved server total.
export const cardCheckout = asyncHandler(async (req, res) => {
  const data = await startCheckout(req.user._id, req.params.id);
  return sendSuccess(res, { data });
});

export const myOrders = asyncHandler(async (req, res) => {
  const { items, meta } = await orders.listMyOrders(req.user._id, req.validated.query);
  return sendSuccess(res, { data: items, meta });
});

export const myOrder = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await orders.getMyOrder(req.user._id, req.params.id) }),
);

export const cancelMine = asyncHandler(async (req, res) => {
  const order = await orders.cancelMyOrder(req.user, req.params.id, req.validated.body.reason);
  return sendSuccess(res, { message: 'Order cancelled', data: order });
});

export const validateCoupon = asyncHandler(async (req, res) => {
  const { code, items } = req.validated.body;
  const q = await orders.quoteOrder({ items, couponCode: code, userId: req.user?._id });
  if (q.couponError) return sendSuccess(res, { data: { valid: false, message: q.couponError } });
  return sendSuccess(res, { data: { valid: true, code: q.coupon.code, discount: q.discount } });
});

// ---- Staff ------------------------------------------------------------------------------
export const listOrders = asyncHandler(async (req, res) => {
  const { items, meta } = await orders.listOrders(req.validated.query, req.user);
  return sendSuccess(res, { data: items, meta });
});

export const statusCounts = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await orders.statusCounts() }),
);

export const getOrder = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await orders.getOrder(req.params.id) }),
);

export const changeStatus = asyncHandler(async (req, res) => {
  const order = await orders.changeStatus(req.params.id, req.validated.body, req.user);
  await audit(req, {
    action: 'order.status',
    entity: 'Order',
    entityId: order._id,
    summary: `${order.orderNumber} -> ${order.status}`,
  });
  return sendSuccess(res, { message: `Order marked ${order.status.replace(/_/g, ' ')}`, data: order });
});

export const assign = asyncHandler(async (req, res) => {
  const order = await orders.assignOrder(req.params.id, req.validated.body.assigneeId);
  await audit(req, { action: 'order.assign', entity: 'Order', entityId: order._id, summary: order.orderNumber });
  return sendSuccess(res, { message: 'Order assigned', data: order });
});

export const claim = asyncHandler(async (req, res) => {
  const order = await orders.assignOrder(req.params.id, req.user._id);
  return sendSuccess(res, { message: 'Order assigned to you', data: order });
});

export const updateNote = asyncHandler(async (req, res) => {
  const order = await orders.updateNote(req.params.id, req.validated.body.internalNote);
  return sendSuccess(res, { message: 'Note saved', data: order });
});

export const markPaid = asyncHandler(async (req, res) => {
  const order = await orders.markPaid(req.params.id, req.validated.body.reference);
  await audit(req, { action: 'order.paid', entity: 'Order', entityId: order._id, summary: order.orderNumber });
  return sendSuccess(res, { message: 'Payment recorded', data: order });
});

export const refund = asyncHandler(async (req, res) => {
  const order = await orders.refundOrder(req.params.id, req.validated.body, req.user);
  await audit(req, {
    action: 'order.refund',
    entity: 'Order',
    entityId: order._id,
    summary: `${order.orderNumber} ($${order.payment?.refund?.amount})`,
  });
  return sendSuccess(res, { message: 'Refund recorded', data: order });
});

// ---- Owner: coupons ---------------------------------------------------------------------------
export const listCoupons = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await coupons.listCoupons() }),
);

export const createCoupon = asyncHandler(async (req, res) => {
  const coupon = await coupons.createCoupon(req.validated.body, req.user._id);
  await audit(req, { action: 'coupon.create', entity: 'Coupon', entityId: coupon._id, summary: coupon.code });
  return sendSuccess(res, { statusCode: 201, message: 'Coupon created', data: coupon });
});

export const updateCoupon = asyncHandler(async (req, res) => {
  const coupon = await coupons.updateCoupon(req.params.id, req.validated.body);
  return sendSuccess(res, { message: 'Coupon updated', data: coupon });
});

export const deleteCoupon = asyncHandler(async (req, res) => {
  await coupons.deleteCoupon(req.params.id);
  await audit(req, { action: 'coupon.delete', entity: 'Coupon', entityId: req.params.id });
  return sendSuccess(res, { message: 'Coupon deleted' });
});
