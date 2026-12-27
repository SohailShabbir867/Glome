import { env } from '../config/env.js';
import { photoFor } from './media.service.js';
import { Order } from '../models/Order.model.js';
import { Product } from '../models/Product.model.js';
import { User } from '../models/User.model.js';
import { Cart } from '../models/Cart.model.js';
import { Coupon } from '../models/Coupon.model.js';
import { StockMovement } from '../models/StockMovement.model.js';
import {
  ORDER_STATUS,
  ORDER_STATUS_FLOW,
  STOCK_RESTORING_STATUSES,
} from '../constants/orderStatus.js';
import { PAYMENT_METHOD, PAYMENT_STATUS } from '../constants/index.js';
import { ROLES, ADMIN_ROLES, OWNER_ROLES } from '../constants/roles.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/escapeRegex.js';
import { getSettings, availablePaymentMethods } from './settings.service.js';
import { evaluateCoupon, redeemCoupon, releaseCoupon } from './coupon.service.js';
import { notify } from './notification.service.js';
import { sendOrderConfirmation, sendOrderStatusEmail } from './email/email.service.js';
import { notifyIfLowStock } from './stockAlert.service.js';
import { logger } from '../utils/logger.js';

const round2 = (n) => Math.round(n * 100) / 100;

const unitPrice = (product, variant) =>
  round2((variant.priceOverride ?? product.price) * (1 - (product.discountPercent || 0) / 100));

// GL-251022-48213 : readable, sortable by date, and short enough to read over the phone.
const makeOrderNumber = () => {
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `GL-${ymd}-${Math.floor(10000 + Math.random() * 90000)}`;
};

/**
 * Turns the cart lines the browser sent into trusted lines.
 * Prices, names and stock always come from the database, never from the request.
 */
const buildLines = async (rawItems) => {
  // Merge duplicate lines of the same variant.
  const merged = new Map();
  for (const item of rawItems) {
    if (!item.variantId) {
      throw ApiError.badRequest('Please select a size and colour');
    }
    const key = `${item.productId}:${item.variantId}`;
    merged.set(key, { ...item, quantity: (merged.get(key)?.quantity || 0) + item.quantity });
  }
  // Enforce the same per-variant cap after merging repeated cart lines.
  const lines = [...merged.values()];
  if (lines.some((line) => line.quantity > 20)) throw ApiError.badRequest('Maximum 20 of each option per order');

  const products = await Product.find({ _id: { $in: lines.map((l) => l.productId) }, isActive: true });
  const byId = new Map(products.map((p) => [p._id.toString(), p]));

  return lines.map((line) => {
    const product = byId.get(line.productId.toString());
    const variant = line.variantId ? product?.variants.id(line.variantId) : null;
    if (!product || !variant) {
      throw ApiError.badRequest('An item in your bag is no longer available. Please review your bag');
    }
    if (variant.stock < line.quantity) {
      throw ApiError.conflict(
        variant.stock === 0
          ? `${product.name} (${variant.size}, ${variant.color.name}) just sold out`
          : `Only ${variant.stock} left of ${product.name} (${variant.size}, ${variant.color.name})`,
      );
    }
    return { product, variant, quantity: line.quantity, price: unitPrice(product, variant) };
  });
};

/** Totals shown in the checkout summary. No side effects. */
export const quoteOrder = async ({ items, couponCode, userId }) => {
  const settings = await getSettings();
  const lines = await buildLines(items);
  const subtotal = round2(lines.reduce((s, l) => s + l.price * l.quantity, 0));

  let discount = 0;
  let coupon = null;
  let couponError = null;
  if (couponCode) {
    try {
      ({ coupon, discount } = await evaluateCoupon(couponCode, { userId, subtotal }));
    } catch (err) {
      if (!err.isOperational) throw err;
      couponError = err.message;
    }
  }

  const taxable = subtotal - discount;
  const shippingFee = taxable >= settings.shipping.freeShippingThreshold ? 0 : settings.shipping.flatFee;
  const tax = round2((taxable * settings.taxRate) / 100);
  const total = round2(taxable + shippingFee + tax);

  return { lines, subtotal, discount, coupon, couponError, shippingFee, tax, total, settings };
};

const reserveStock = async (lines, orderRef) => {
  const done = [];
  try {
    for (const l of lines) {
      const updated = await Product.findOneAndUpdate(
        {
          _id: l.product._id,
          // A product may have been withdrawn since the customer received a quote.
          isActive: true,
          variants: { $elemMatch: { _id: l.variant._id, stock: { $gte: l.quantity } } },
        },
        { $inc: { 'variants.$.stock': -l.quantity, soldCount: l.quantity } },
        { returnDocument: 'after' },
      );
      if (!updated) {
        throw ApiError.conflict(
          `${l.product.name} (${l.variant.size}, ${l.variant.color.name}) just sold out`,
        );
      }
      done.push(l);
      await StockMovement.create({
        product: l.product._id,
        variantId: l.variant._id,
        sku: l.variant.sku,
        delta: -l.quantity,
        stockAfter: updated.variants.id(l.variant._id).stock,
        reason: 'sale',
        order: orderRef,
      });
      notifyIfLowStock(updated).catch(() => {});
    }
  } catch (err) {
    await restoreLines(done, orderRef, 'cancellation').catch((e) => logger.error('Stock rollback failed', e));
    throw err;
  }
};

const restoreLines = async (lines, orderRef, reason) => {
  for (const l of lines) {
    const productId = l.product?._id ?? l.product;
    const variantId = l.variant?._id ?? l.variantId;
    const updated = await Product.findOneAndUpdate(
      { _id: productId, 'variants._id': variantId },
      { $inc: { 'variants.$.stock': l.quantity, soldCount: -l.quantity } },
      { returnDocument: 'after' },
    );
    if (updated) {
      await StockMovement.create({
        product: productId,
        variantId,
        sku: l.variant?.sku ?? l.sku,
        delta: l.quantity,
        stockAfter: updated.variants.id(variantId)?.stock ?? 0,
        reason,
        order: orderRef,
      });
    }
  }
};

/**
 * Strips internal staff remarks, operational assignment, idempotency keys,
 * and confidential wholesale cost margins from customer-facing order responses (SRV-004).
 */
export const sanitizeCustomerOrder = (order) => {
  if (!order) return order;
  const doc = typeof order.toObject === 'function' ? order.toObject() : { ...order };

  // Strip internal staff & operational fields
  delete doc.internalNote;
  delete doc.assignedTo;
  delete doc.idempotencyKey;
  // Only the authenticated checkout endpoint can issue a hosted payment URL.
  if (doc.payment) {
    doc.payment = { ...doc.payment };
    delete doc.payment.sessionId;
    delete doc.payment.mode;
  }

  // Strip procurement cost from items
  if (Array.isArray(doc.items)) {
    doc.items = doc.items.map((item) => {
      const sanitized = typeof item.toObject === 'function' ? item.toObject() : { ...item };
      delete sanitized.cost;
      delete sanitized.costPrice;
      return sanitized;
    });
  }

  // Strip internal staff remarks from statusHistory
  if (Array.isArray(doc.statusHistory)) {
    doc.statusHistory = doc.statusHistory.map((sh) => {
      const sanitized = typeof sh.toObject === 'function' ? sh.toObject() : { ...sh };
      delete sanitized.note;
      return sanitized;
    });
  }

  return doc;
};

export const placeOrder = async (user, body) => {
  if (user.role && user.role !== ROLES.CUSTOMER) {
    throw ApiError.forbidden('Admin accounts cannot place store orders. Please switch to a customer account.');
  }

  const { items, couponCode, paymentMethod, address, addressId, customerNote, idempotencyKey } = body;

  // The HTTP header must obey the same size bound as the validated request body.
  if (idempotencyKey && idempotencyKey.length > 100) throw ApiError.badRequest('Invalid order retry key');
  if (idempotencyKey) {
    const existing = await Order.findOne({ idempotencyKey, user: user._id });
    if (existing) return sanitizeCustomerOrder(existing);
  }

  // Abuse prevention: Cap open unpaid orders per customer account (SRV-009)
  const MAX_OPEN_UNPAID_ORDERS = 5;
  const openCount = await Order.countDocuments({
    user: user._id,
    status: { $nin: [ORDER_STATUS.CANCELLED, ORDER_STATUS.RETURNED] },
    'payment.status': PAYMENT_STATUS.PENDING,
  });
  if (openCount >= MAX_OPEN_UNPAID_ORDERS) {
    throw ApiError.badRequest(
      `You have ${openCount} open unpaid orders pending fulfillment. Please complete or await delivery of existing orders before placing new ones.`
    );
  }

  const quote = await quoteOrder({ items, couponCode, userId: user._id });
  if (couponCode && quote.couponError) throw ApiError.badRequest(quote.couponError);

  // Recheck demo mode, payment configuration and currency before reserving anything.
  if (!availablePaymentMethods(quote.settings).includes(paymentMethod) ||
      (paymentMethod === PAYMENT_METHOD.CARD && quote.total <= 0)) {
    throw ApiError.badRequest('Choose another payment method for this order.');
  }
  let shippingAddress = address;
  if (addressId) {
    shippingAddress = user.addresses.id(addressId)?.toObject();
    if (!shippingAddress) throw ApiError.badRequest('Choose a saved address or enter a new one');
  }
  if (!shippingAddress) throw ApiError.badRequest('Add a delivery address');

  const orderRef = new Order()._id; // reserve an id so stock movements can point at the order
  await reserveStock(quote.lines, orderRef);

  let couponRedeemed = false;
  let order;
  try {
    if (quote.coupon) {
      await redeemCoupon(quote.coupon._id, user._id);
      couponRedeemed = true;
    }

    // Sequential round-robin assignment across active admins
    let assignedAdminId = null;
    try {
      const activeAdmins = await User.find({
        role: { $in: ADMIN_ROLES },
        status: 'active',
      })
        .sort({ _id: 1 })
        .select('_id');

      if (activeAdmins.length > 0) {
        const lastAssigned = await Order.findOne({
          assignedTo: { $in: activeAdmins.map((s) => s._id) },
        })
          .sort({ createdAt: -1 })
          .select('assignedTo');

        if (lastAssigned?.assignedTo) {
          const prevIdx = activeAdmins.findIndex((s) => s._id.equals(lastAssigned.assignedTo));
          const nextIdx = prevIdx !== -1 ? (prevIdx + 1) % activeAdmins.length : 0;
          assignedAdminId = activeAdmins[nextIdx]._id;
        } else {
          assignedAdminId = activeAdmins[0]._id;
        }
      }
    } catch (assignErr) {
      logger.warn('Failed to round-robin assign admin to order:', assignErr.message);
    }

    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        order = await Order.create({
          _id: orderRef,
          isDemo: Boolean(quote.settings.store.demo),
          orderNumber: makeOrderNumber(),
          user: user._id,
          items: quote.lines.map((l) => ({
            product: l.product._id,
            variantId: l.variant._id,
            name: l.product.name,
            slug: l.product.slug,
            image: photoFor(l.product.images, l.variant.color.name),
            sku: l.variant.sku,
            size: l.variant.size,
            color: l.variant.color.name,
            price: l.price,
            cost: l.product.costPrice ?? 0,
            quantity: l.quantity,
          })),
          shippingAddress: {
            fullName: shippingAddress.fullName,
            phone: shippingAddress.phone,
            line1: shippingAddress.line1,
            line2: shippingAddress.line2,
            city: shippingAddress.city,
            state: shippingAddress.state,
            postalCode: shippingAddress.postalCode,
            country: shippingAddress.country,
          },
          payment: {
            method: paymentMethod,
            ...(paymentMethod === PAYMENT_METHOD.CARD && { currency: quote.settings.store.currency.toLowerCase(), mode: env.STRIPE_MODE }),
            status: PAYMENT_STATUS.PENDING,
          },
          subtotal: quote.subtotal,
          discount: quote.discount,
          shippingFee: quote.shippingFee,
          tax: quote.tax,
          total: quote.total,
          couponCode: quote.coupon?.code,
          customerNote,
          assignedTo: assignedAdminId,
          idempotencyKey: idempotencyKey || undefined,
          statusHistory: [{ status: ORDER_STATUS.PENDING, note: 'Order placed', by: user._id }],
        });
        break;
      } catch (err) {
        // Order numbers are random; on the rare clash just draw another one.
        if (err.code === 11000 && err.keyPattern?.orderNumber && attempt < 3) continue;
        throw err;
      }
    }

    // The order is durable. A cart or profile outage must not erase a completed checkout.
    const profile = {
      $inc: { 'stats.orderCount': 1, 'stats.totalSpent': order.total },
      $set: { 'stats.lastOrderAt': new Date() },
    };
    if (body.saveAddress && address && !addressId) {
      profile.$push = { addresses: { ...address, isDefault: user.addresses.length === 0 } };
    }
    await User.updateOne({ _id: user._id }, profile)
      .catch((e) => logger.error('Order profile update failed', { orderId: orderRef, message: e.message }));
    // Preserve a bag updated by a second device after this checkout was recorded.
    await Cart.deleteOne({ user: user._id, updatedAt: { $lte: order.createdAt } })
      .catch((e) => logger.error('Order bag cleanup failed', { orderId: orderRef, message: e.message }));

    if (assignedAdminId) {
      notify({
        user: assignedAdminId,
        type: 'order',
        title: `New order assigned: ${order.orderNumber}`,
        body: `${order.items.length} item${order.items.length > 1 ? 's' : ''} · ${order.total}`,
        link: `/admin/orders?open=${order._id}`,
      });
    }

    notify({
      role: ROLES.ADMIN,
      type: 'order',
      title: `New order ${order.orderNumber}`,
      body: `${order.shippingAddress.fullName} · ${order.total}`,
      link: `/admin/orders?open=${order._id}`,
    });
    // Sample orders must never send real payment or dispatch instructions.
    // Use the same payment settings the shopper saw when the order was placed.
    if (!order.isDemo) sendOrderConfirmation(order, user, quote.settings).catch((e) => logger.warn('Order email failed', e.message));

    return sanitizeCustomerOrder(order);
  } catch (err) {
    // After an acknowledged insert, never undo inventory for a durable order.
    if (order) {
      logger.error('Order follow-up failed', { orderId: orderRef, message: err.message });
      return sanitizeCustomerOrder(order);
    }
    // A network error may mean the insert was acknowledged only on the database side.
    // Do not release its inventory if the record exists or the outcome remains unknown.
    const persisted = await Order.findById(orderRef);
    if (persisted) return sanitizeCustomerOrder(persisted);

    // Roll back the losing request exactly once, using a valid stock ledger reason on every line.
    await restoreLines(quote.lines, orderRef, 'cancellation');
    if (couponRedeemed) await releaseCoupon(quote.coupon._id, user._id);
    if (idempotencyKey && err.code === 11000 && (err.keyPattern?.idempotencyKey || err.message?.includes('idempotencyKey'))) {
      const winner = await Order.findOne({ idempotencyKey, user: user._id });
      if (winner) return sanitizeCustomerOrder(winner);
    }
    throw err;
  }
};

// ---- Reading ---------------------------------------------------------------------------

export const listMyOrders = async (userId, { page = 1, limit = 10, orderNumber, q } = {}) => {
  const filter = { user: userId };
  if (orderNumber) {
    filter.orderNumber = { $regex: new RegExp(`^${escapeRegex(orderNumber.trim())}$`, 'i') };
  } else if (q) {
    const rx = new RegExp(escapeRegex(q.trim()), 'i');
    filter.$or = [
      { orderNumber: rx },
      { 'items.name': rx },
    ];
  }
  const [items, total] = await Promise.all([
    Order.find(filter)
      .select('-internalNote -assignedTo -idempotencyKey')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Order.countDocuments(filter),
  ]);
  return { items: items.map(sanitizeCustomerOrder), meta: { page, limit, total, pages: Math.ceil(total / limit) } };
};

export const getMyOrder = async (userId, id) => {
  const order = await Order.findOne({ _id: id, user: userId })
    .select('-internalNote -assignedTo -idempotencyKey')
    .lean();
  if (!order) throw ApiError.notFound('Order not found');
  return sanitizeCustomerOrder(order);
};


export const listOrders = async (q, actor) => {
  const filter = {};
  if (q.status) filter.status = { $in: q.status.split(',') };
  if (q.paymentStatus) filter['payment.status'] = q.paymentStatus;
  if (q.mine) filter.assignedTo = actor._id;
  if (q.unassigned) filter.assignedTo = null;
  if (q.from || q.to) {
    filter.createdAt = {};
    if (q.from) filter.createdAt.$gte = q.from;
    if (q.to) filter.createdAt.$lte = q.to;
  }
  if (q.q) {
    const rx = new RegExp(escapeRegex(q.q), 'i');
    const users = await User.find({ $or: [{ name: rx }, { email: rx }] }).select('_id').limit(50).lean();
    filter.$or = [
      { orderNumber: rx },
      { 'shippingAddress.fullName': rx },
      { 'shippingAddress.phone': rx },
      { user: { $in: users.map((u) => u._id) } },
    ];
  }

  const [items, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((q.page - 1) * q.limit)
      .limit(q.limit)
      .populate('user', 'name email phone')
      .populate('assignedTo', 'name')
      .lean(),
    Order.countDocuments(filter),
  ]);
  return { items, meta: { page: q.page, limit: q.limit, total, pages: Math.ceil(total / q.limit) } };
};

export const getOrder = async (id) => {
  const order = await Order.findById(id)
    .populate('user', 'name email phone stats')
    .populate('assignedTo', 'name')
    .populate('statusHistory.by', 'name')
    .lean();
  if (!order) throw ApiError.notFound('Order not found');
  return order;
};

// Count per status for the filter tabs at the top of the orders table.
export const statusCounts = async () => {
  const rows = await Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]);
  return Object.fromEntries(rows.map((r) => [r._id, r.count]));
};

// ---- Changing -----------------------------------------------------------------------------

const customerFacing = new Set([
  ORDER_STATUS.CONFIRMED,
  ORDER_STATUS.SHIPPED,
  ORDER_STATUS.OUT_FOR_DELIVERY,
  ORDER_STATUS.DELIVERED,
  ORDER_STATUS.CANCELLED,
  ORDER_STATUS.RETURNED,
]);

export const changeStatus = async (id, { status, note, tracking, cancelReason }, actor, expiredSessionId) => {
  const order = await Order.findById(id);
  if (!order) throw ApiError.notFound('Order not found');

  // Idempotent retry: if already in the target status, return current order
  if (order.status === status) return order;

  // Protect inventory while a Stripe session can still collect payment.
  const card = order.payment.method === PAYMENT_METHOD.CARD;
  if (card) {
    if (order.payment.status === PAYMENT_STATUS.PENDING &&
        (status !== ORDER_STATUS.CANCELLED || (order.payment.sessionId && order.payment.sessionId !== expiredSessionId))) {
      throw ApiError.conflict('Wait for Stripe to confirm payment or expire the checkout.');
    }
    if (order.payment.status === PAYMENT_STATUS.PAID && STOCK_RESTORING_STATUSES.includes(status)) {
      throw ApiError.conflict('Refund this order in Stripe before cancelling or returning it.');
    }
    if (order.payment.status === PAYMENT_STATUS.REFUNDED && !STOCK_RESTORING_STATUSES.includes(status)) {
      throw ApiError.conflict('A refunded order cannot be fulfilled.');
    }
  }
  const allowed = ORDER_STATUS_FLOW[order.status] || [];
  if (!allowed.includes(status)) {
    throw ApiError.badRequest(`An order that is ${order.status.replace(/_/g, ' ')} cannot become ${status.replace(/_/g, ' ')}`);
  }
  if (status === ORDER_STATUS.CANCELLED && !cancelReason) {
    throw ApiError.badRequest('Add a reason for the cancellation');
  }
  if (status === ORDER_STATUS.SHIPPED && !(tracking?.trackingNumber || order.tracking?.trackingNumber)) {
    throw ApiError.badRequest('Add a courier tracking number before shipping');
  }

  const setFields = {
    status,
    ...(order.assignedTo ? {} : (ADMIN_ROLES.includes(actor?.role) ? { assignedTo: actor._id } : {})),
  };

  if (tracking) {
    for (const [key, value] of Object.entries(tracking)) {
      setFields[`tracking.${key}`] = value;
    }
  }
  if (status === ORDER_STATUS.SHIPPED) setFields['tracking.shippedAt'] = new Date();
  if (status === ORDER_STATUS.DELIVERED) {
    setFields['tracking.deliveredAt'] = new Date();
    // Cash on delivery is collected when the parcel is handed over.
    if (order.payment.method === PAYMENT_METHOD.COD) {
      setFields['payment.status'] = PAYMENT_STATUS.PAID;
      setFields['payment.paidAt'] = new Date();
    }
  }
  if (status === ORDER_STATUS.CANCELLED) {
    setFields.cancelReason = cancelReason;
    if (card && order.payment.status === PAYMENT_STATUS.PENDING) setFields['payment.status'] = PAYMENT_STATUS.FAILED;
    if (order.payment.status === PAYMENT_STATUS.PAID) {
      setFields['payment.status'] = PAYMENT_STATUS.REFUNDED;
      setFields['payment.refund'] = {
        amount: order.total,
        reason: cancelReason || 'Order cancellation',
        reference: `CANCEL-${order.orderNumber}`,
        refundedAt: new Date(),
        by: actor?._id,
      };
    }
  }
  if (status === ORDER_STATUS.RETURNED && order.payment.status === PAYMENT_STATUS.PAID) {
    setFields['payment.status'] = PAYMENT_STATUS.REFUNDED;
    setFields['payment.refund'] = {
      amount: order.total,
      reason: cancelReason || 'Order returned',
      reference: `RET-${order.orderNumber}`,
      refundedAt: new Date(),
      by: actor?._id,
    };
  }

  // Atomic Compare-and-Set (CAS) transition on current status (SRV-007)
  const updatedOrder = await Order.findOneAndUpdate(
    // A concurrent payment or refund invalidates an earlier cancellation decision.
    { _id: id, status: order.status, 'payment.status': order.payment.status, ...(card && {
      'payment.sessionId': order.payment.sessionId || { $exists: false },
    }) },
    {
      $set: setFields,
      $push: {
        statusHistory: { status, note, by: actor?._id, at: new Date() },
      },
    },
    { returnDocument: 'after' },
  );

  if (!updatedOrder) {
    const latest = await Order.findById(id);
    if (latest && latest.status === status) return latest;
    throw ApiError.conflict('Order status was modified concurrently');
  }

  // Stock restoration and user stats adjustment: executed ONLY once by the winning CAS transition (SRV-007)
  if (STOCK_RESTORING_STATUSES.includes(status)) {
    const linesToRestore = [];
    for (const i of updatedOrder.items) {
      const remaining = Math.max(0, i.quantity - (i.returnedQuantity || 0));
      if (remaining > 0) {
        linesToRestore.push({
          product: i.product,
          variantId: i.variantId,
          sku: i.sku,
          quantity: remaining,
        });
        i.returnedQuantity = (i.returnedQuantity || 0) + remaining;
      }
    }

    if (linesToRestore.length > 0) {
      await restoreLines(
        linesToRestore,
        updatedOrder._id,
        status === ORDER_STATUS.CANCELLED ? 'cancellation' : 'return',
      );
      await updatedOrder.save();
    }

    await User.updateOne(
      { _id: updatedOrder.user },
      { $inc: { 'stats.orderCount': -1, 'stats.totalSpent': -updatedOrder.total } },
    );
    if (updatedOrder.couponCode) {
      const coupon = await Coupon.findOne({ code: updatedOrder.couponCode });
      if (coupon) await releaseCoupon(coupon._id, updatedOrder.user).catch(() => {});
    }
  }

  const customer = await User.findById(updatedOrder.user);
  if (customer) {
    notify({
      user: customer._id,
      type: 'order',
      title: `Order ${updatedOrder.orderNumber} is ${status.replace(/_/g, ' ')}`,
      link: `/account/orders/${updatedOrder._id}`,
    });
    if (!updatedOrder.isDemo && customerFacing.has(status)) sendOrderStatusEmail(updatedOrder, customer).catch(() => {});
  }
  return updatedOrder;
};

export const cancelMyOrder = async (user, id, reason) => {
  const order = await Order.findOne({ _id: id, user: user._id });
  if (!order) throw ApiError.notFound('Order not found');
  if (![ORDER_STATUS.PENDING, ORDER_STATUS.CONFIRMED].includes(order.status)) {
    throw ApiError.badRequest('This order is already being prepared. Contact support to change it');
  }
  const cancelled = await changeStatus(id, { status: ORDER_STATUS.CANCELLED, cancelReason: reason || 'Cancelled by customer' }, user);
  return sanitizeCustomerOrder(cancelled);
};

export const assignOrder = async (id, assigneeId) => {
  const order = await Order.findById(id);
  if (!order) throw ApiError.notFound('Order not found');
  if (assigneeId) {
    const staff = await User.findOne({
      _id: assigneeId,
      role: { $in: ADMIN_ROLES },
    });
    if (!staff) throw ApiError.badRequest('That person cannot be assigned orders');
  }
  order.assignedTo = assigneeId || undefined;
  await order.save();
  return order;
};

export const updateNote = async (id, internalNote) => {
  const order = await Order.findByIdAndUpdate(id, { internalNote }, { returnDocument: 'after' });
  if (!order) throw ApiError.notFound('Order not found');
  return order;
};

export const markPaid = async (id, reference) => {
  const order = await Order.findById(id);
  if (!order) throw ApiError.notFound('Order not found');

  // Staff cannot override provider payment confirmation.
  if (order.payment.method === PAYMENT_METHOD.CARD) throw ApiError.conflict('Card payments are verified by Stripe.');
  if (order.status === ORDER_STATUS.CANCELLED || order.status === ORDER_STATUS.RETURNED) {
    throw ApiError.badRequest(`Cannot mark payment for an order with status "${order.status}"`);
  }
  if (order.payment.status === PAYMENT_STATUS.PAID) {
    throw ApiError.badRequest('Order is already marked as paid');
  }
  if (order.payment.status === PAYMENT_STATUS.REFUNDED) {
    throw ApiError.badRequest('Cannot mark payment for a refunded order');
  }

  // Atomic Compare-and-Set: only update if still pending
  const updated = await Order.findOneAndUpdate(
    // A cancellation must also prevent a late manual payment confirmation.
    { _id: id, status: order.status, 'payment.status': PAYMENT_STATUS.PENDING },
    {
      $set: {
        'payment.status': PAYMENT_STATUS.PAID,
        'payment.paidAt': new Date(),
        ...(reference ? { 'payment.reference': reference } : {}),
      },
    },
    { returnDocument: 'after' },
  );

  if (!updated) {
    const latest = await Order.findById(id);
    if (latest && latest.payment.status === PAYMENT_STATUS.PAID) return latest;
    throw ApiError.conflict('Order payment status was modified concurrently');
  }

  return updated;
};

export const refundOrder = async (id, { amount, reason, reference } = {}, actor) => {
  const order = await Order.findById(id);
  if (!order) throw ApiError.notFound('Order not found');

  if (order.payment.status !== PAYMENT_STATUS.PAID) {
    throw ApiError.badRequest('Only paid orders can be refunded');
  }

  // Recording a manual refund must never simulate a card refund.
  if (order.payment.method === PAYMENT_METHOD.CARD) throw ApiError.conflict('Process the refund in Stripe.');
  const refundAmount = amount ? Math.min(Number(amount), order.total) : order.total;
  if (refundAmount <= 0) {
    throw ApiError.badRequest('Refund amount must be greater than zero');
  }

  const refundRecord = {
    amount: refundAmount,
    reason: reason || 'Customer return / refund',
    reference: reference || `REF-${Date.now()}`,
    refundedAt: new Date(),
    by: actor?._id,
  };

  // Atomic Compare-and-Set to ensure payment is still PAID (SRV-007, SRV-010)
  const updatedOrder = await Order.findOneAndUpdate(
    { _id: id, 'payment.status': PAYMENT_STATUS.PAID },
    {
      $set: {
        'payment.status': PAYMENT_STATUS.REFUNDED,
        'payment.refund': refundRecord,
      },
    },
    { returnDocument: 'after' },
  );

  if (!updatedOrder) {
    const latest = await Order.findById(id);
    if (latest && latest.payment.status === PAYMENT_STATUS.REFUNDED) return latest;
    throw ApiError.conflict('Refund already processed or order is no longer in paid status');
  }

  // If a full refund is recorded for an order that is still pending or confirmed, cancel and restore stock
  if (refundAmount >= updatedOrder.total && [ORDER_STATUS.PENDING, ORDER_STATUS.CONFIRMED].includes(updatedOrder.status)) {
    await changeStatus(id, { status: ORDER_STATUS.CANCELLED, cancelReason: reason || 'Refund issued' }, actor).catch(() => {});
  }

  notify({
    user: updatedOrder.user,
    type: 'order',
    title: `Refund processed for order ${updatedOrder.orderNumber}`,
    body: `A refund of ${refundRecord.amount} has been processed.`,
    link: `/account/orders/${updatedOrder._id}`,
  });

  // Notify store owners of the refund
  try {
    const owners = await User.find({ role: { $in: OWNER_ROLES } }).select('_id');
    for (const owner of owners) {
      notify({
        user: owner._id,
        type: 'order',
        title: `Refund recorded for ${updatedOrder.orderNumber}`,
        body: `Refund of ${refundRecord.amount} recorded by ${actor?.name || 'Staff'}. Reason: ${refundRecord.reason}`,
        link: `/admin/orders`,
      });
    }
  } catch (err) {
    logger.warn('Failed to notify owners of refund', { err: err.message, orderId: updatedOrder._id });
  }

  return updatedOrder;
};
