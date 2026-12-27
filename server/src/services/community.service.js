import crypto from 'node:crypto';
import { ContactMessage } from '../models/ContactMessage.model.js';
import { Subscriber } from '../models/Subscriber.model.js';
import { User } from '../models/User.model.js';
import { Exchange } from '../models/Exchange.model.js';
import { Order } from '../models/Order.model.js';
import { Product } from '../models/Product.model.js';
import { StockMovement } from '../models/StockMovement.model.js';
import { MESSAGE_STATUS, EXCHANGE_STATUS, PAYMENT_STATUS } from '../constants/index.js';
import { ORDER_STATUS } from '../constants/orderStatus.js';
import { ROLES, PERMISSIONS, hasPermission } from '../constants/roles.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/escapeRegex.js';
import { notify } from './notification.service.js';
import { sendContactReply, parseUnsubscribeToken, sendNewsletterConfirmation } from './email/email.service.js';
import { logger } from '../utils/logger.js';

// ---- Contact form -------------------------------------------------------------------
export const createContactMessage = async (data, user) => {
  const msg = await ContactMessage.create({ ...data, user: user?._id });
  notify({
    role: ROLES.ADMIN,
    type: 'message',
    title: `New message from ${msg.name}`,
    body: msg.subject || msg.message.slice(0, 80),
    link: '/admin/messages',
  });
  return msg;
};

export const getCustomerMessages = async (userId) => {
  const [messages, latestOrder] = await Promise.all([
    ContactMessage.find({ user: userId })
      .sort({ createdAt: 1 })
      .populate('replies.by', 'name role')
      .populate('salesman', 'name email')
      .lean(),
    Order.findOne({ user: userId, assignedTo: { $exists: true, $ne: null } })
      .sort({ createdAt: -1 })
      .populate('assignedTo', 'name email')
      .lean(),
  ]);

  return {
    messages,
    assignedSalesman: latestOrder?.assignedTo || null,
  };
};

export const sendCustomerChatMessage = async (userId, user, text, orderId) => {
  let salesmanId = null;
  if (orderId) {
    const order = await Order.findOne({ _id: orderId, user: userId });
    salesmanId = order?.assignedTo;
  }
  if (!salesmanId) {
    const latestOrder = await Order.findOne({ user: userId, assignedTo: { $exists: true, $ne: null } })
      .sort({ createdAt: -1 });
    salesmanId = latestOrder?.assignedTo;
  }
  if (!salesmanId) {
    const adminUser = await User.findOne({ role: { $in: [ROLES.ADMIN, ROLES.SUPER_ADMIN] }, status: 'active' }).sort({ _id: 1 });
    if (adminUser) salesmanId = adminUser._id;
  }

  let activeMsg = await ContactMessage.findOne({ user: userId, status: { $ne: MESSAGE_STATUS.CLOSED } }).sort({ updatedAt: -1 });
  if (activeMsg) {
    activeMsg.replies.push({
      body: text,
      by: userId,
      at: new Date(),
    });
    activeMsg.status = MESSAGE_STATUS.OPEN;
    if (salesmanId && !activeMsg.salesman) activeMsg.salesman = salesmanId;
    await activeMsg.save();
  } else {
    activeMsg = await ContactMessage.create({
      name: user.name,
      email: user.email,
      subject: orderId ? `Order #${orderId}` : 'Customer Live Support',
      message: text,
      user: userId,
      salesman: salesmanId,
      status: MESSAGE_STATUS.OPEN,
    });
  }

  notify({
    role: ROLES.ADMIN,
    type: 'message',
    title: `Chat from ${user.name}`,
    body: text.slice(0, 80),
    link: '/admin/messages',
  });

  return activeMsg;
};

export const listMessages = async ({ status, q, page, limit }) => {
  const filter = {};
  if (status) filter.status = status;
  if (q) {
    const rx = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ name: rx }, { email: rx }, { subject: rx }];
  }
  const [items, total] = await Promise.all([
    ContactMessage.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('replies.by', 'name')
      .lean(),
    ContactMessage.countDocuments(filter),
  ]);
  return { items, meta: { page, limit, total, pages: Math.ceil(total / limit) } };
};

export const replyToMessage = async (id, body, staff) => {
  const msg = await ContactMessage.findById(id);
  if (!msg) throw ApiError.notFound('Message not found');
  msg.replies.push({ body, by: staff._id });
  msg.status = MESSAGE_STATUS.REPLIED;
  await msg.save();
  await sendContactReply({ to: msg.email, name: msg.name, reply: body, original: msg.message });
  return msg;
};

export const setMessageStatus = async (id, status) => {
  const msg = await ContactMessage.findByIdAndUpdate(id, { status }, { returnDocument: 'after' });
  if (!msg) throw ApiError.notFound('Message not found');
  return msg;
};

// ---- Newsletter -------------------------------------------------------------------------
export const subscribe = async (email, source = 'website') => {
  const normalized = email.toLowerCase().trim();
  let sub = await Subscriber.findOne({ email: normalized });

  // If already subscribed, return gracefully
  if (sub && sub.status === 'subscribed') {
    return { status: 'subscribed', message: 'You are subscribed to the newsletter' };
  }

  const confirmToken = crypto.randomBytes(24).toString('hex');

  if (sub) {
    // If previously unsubscribed or pending, require fresh confirmation (SRV-012)
    // Never transition unsubscribed -> subscribed directly without email confirmation
    sub.status = 'pending';
    sub.confirmToken = confirmToken;
    sub.source = source;
    await sub.save();
  } else {
    sub = await Subscriber.create({
      email: normalized,
      source,
      status: 'pending',
      confirmToken,
    });
  }

  // Send double opt-in confirmation email
  await sendNewsletterConfirmation(normalized, confirmToken).catch((err) => {
    logger.warn('Failed to send newsletter confirmation email:', err.message);
  });

  return { status: 'pending', message: 'Please check your inbox to confirm your subscription.' };
};

export const confirmSubscription = async (token) => {
  if (!token) throw ApiError.badRequest('Confirmation token is required');
  const sub = await Subscriber.findOne({ confirmToken: token });
  if (!sub) {
    throw ApiError.badRequest('Invalid or expired confirmation link');
  }

  sub.status = 'subscribed';
  sub.confirmedAt = new Date();
  sub.confirmToken = undefined;
  sub.unsubscribedAt = undefined;
  await sub.save();
  return sub;
};

export const unsubscribe = async (token) => {
  const parsed = parseUnsubscribeToken(token);
  if (!parsed) throw ApiError.badRequest('This unsubscribe link is not valid');

  if (parsed.kind === 'user') {
    const user = await User.findByIdAndUpdate(parsed.id, { marketingOptIn: false });
    if (user) {
      await Subscriber.updateOne(
        { email: user.email },
        { status: 'unsubscribed', unsubscribedAt: new Date() },
      );
    }
    return;
  }
  const sub = await Subscriber.findOneAndUpdate(
    { unsubscribeToken: parsed.token },
    { status: 'unsubscribed', unsubscribedAt: new Date() },
  );
  if (!sub) throw ApiError.badRequest('This unsubscribe link is not valid');
};

// ---- Exchanges and returns -------------------------------------------------------------------
const RETURN_WINDOW_DAYS = 14;

export const requestExchange = async (user, { orderId, type, items, reason, desiredSize }) => {
  const order = await Order.findOne({ _id: orderId, user: user._id });
  if (!order) throw ApiError.notFound('Order not found');
  if (order.status !== ORDER_STATUS.DELIVERED) {
    throw ApiError.badRequest('Only delivered orders can be returned or exchanged');
  }
  const deliveredAt = order.tracking?.deliveredAt || order.updatedAt;
  if (Date.now() - new Date(deliveredAt).getTime() > RETURN_WINDOW_DAYS * 86400000) {
    throw ApiError.badRequest(`The ${RETURN_WINDOW_DAYS}-day return window for this order has passed`);
  }

  const seenIds = new Set();
  const lines = items.map((it) => {
    const idStr = String(it.orderItemId);
    if (seenIds.has(idStr)) {
      throw ApiError.badRequest('Duplicate items in return/exchange request');
    }
    seenIds.add(idStr);

    const line = order.items.id(it.orderItemId);
    if (!line) throw ApiError.badRequest('One of the selected items is not in this order');
    const available = Math.max(0, line.quantity - (line.returnedQuantity || 0));
    if (available <= 0) {
      throw ApiError.badRequest(`"${line.name}" has already been fully returned`);
    }
    if (it.quantity > available) {
      throw ApiError.badRequest(`You can only return up to ${available} of ${line.name}`);
    }
    return { orderItemId: line._id, name: line.name, quantity: it.quantity };
  });

  const open = await Exchange.exists({
    order: order._id,
    status: { $in: [EXCHANGE_STATUS.REQUESTED, EXCHANGE_STATUS.APPROVED, EXCHANGE_STATUS.RECEIVED] },
  });
  if (open) throw ApiError.conflict('You already have an open request for this order');

  let ticket;
  let attempts = 0;
  while (!ticket && attempts < 5) {
    attempts += 1;
    const ticketNumber = `EX-${crypto.randomInt(100000, 999999)}`;
    try {
      ticket = await Exchange.create({
        ticketNumber,
        order: order._id,
        user: user._id,
        type,
        items: lines,
        reason,
        desiredSize,
      });
    } catch (err) {
      if (err.code === 11000 && attempts < 5) continue;
      throw err;
    }
  }
  notify({
    role: ROLES.ADMIN,
    type: 'exchange',
    title: `${type === 'return' ? 'Return' : 'Exchange'} request ${ticket.ticketNumber}`,
    body: `${order.orderNumber}: ${reason.slice(0, 80)}`,
    link: '/admin/exchanges',
  });
  return ticket;
};

export const myExchanges = (userId) =>
  Exchange.find({ user: userId }).sort({ createdAt: -1 }).populate('order', 'orderNumber').lean();

export const listExchanges = async ({ status, page, limit }) => {
  const filter = status ? { status } : {};
  const [items, total] = await Promise.all([
    Exchange.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('order', 'orderNumber total')
      .populate('user', 'name email')
      .lean(),
    Exchange.countDocuments(filter),
  ]);
  return { items, meta: { page, limit, total, pages: Math.ceil(total / limit) } };
};

const EXCHANGE_FLOW = {
  [EXCHANGE_STATUS.REQUESTED]: [EXCHANGE_STATUS.APPROVED, EXCHANGE_STATUS.REJECTED],
  [EXCHANGE_STATUS.APPROVED]: [EXCHANGE_STATUS.RECEIVED, EXCHANGE_STATUS.REJECTED],
  [EXCHANGE_STATUS.RECEIVED]: [EXCHANGE_STATUS.COMPLETED],
  [EXCHANGE_STATUS.REJECTED]: [],
  [EXCHANGE_STATUS.COMPLETED]: [],
};

export const updateExchange = async (id, { status, resolutionNote }, staff) => {
  const ticket = await Exchange.findById(id);
  if (!ticket) throw ApiError.notFound('Request not found');

  // Idempotent retry: if already in target status, return ticket
  if (ticket.status === status) return ticket;

  if (!(EXCHANGE_FLOW[ticket.status] || []).includes(status)) {
    throw ApiError.badRequest(`A ${ticket.status} request cannot become ${status}`);
  }

  // Completing a return issues a real financial refund; require orders.refund permission
  if (status === EXCHANGE_STATUS.COMPLETED && ticket.type === 'return') {
    if (!hasPermission(staff, PERMISSIONS.ORDERS_REFUND)) {
      throw ApiError.forbidden('Only a store administrator can complete return refunds');
    }
    // Do not complete a card return until the provider confirms the refund.
    const paymentOrder = await Order.findById(ticket.order).select('payment');
    if (paymentOrder?.payment.method === 'card' && paymentOrder.payment.status !== PAYMENT_STATUS.REFUNDED) {
      throw ApiError.conflict('Complete the refund in Stripe before closing this return.');
    }
  }

  // Atomic Compare-and-Set to prevent concurrent status advancements / duplicate stock restorations (SRV-007)
  const updatedTicket = await Exchange.findOneAndUpdate(
    { _id: id, status: ticket.status },
    {
      $set: {
        status,
        handledBy: staff._id,
        ...(resolutionNote ? { resolutionNote } : {}),
      },
    },
    { returnDocument: 'after' },
  );

  if (!updatedTicket) {
    const latest = await Exchange.findById(id);
    if (latest && latest.status === status) return latest;
    throw ApiError.conflict('Exchange status was modified concurrently');
  }

  // Items that come back go back on the shelf (executed only once by the winning CAS transition)
  if (status === EXCHANGE_STATUS.RECEIVED) {
    const order = await Order.findById(updatedTicket.order);
    if (order) {
      let orderModified = false;
      for (const it of updatedTicket.items) {
        const line = order.items.id(it.orderItemId);
        if (!line) continue;
        const availableToReturn = Math.max(0, line.quantity - (line.returnedQuantity || 0));
        const qtyToReturn = Math.min(it.quantity, availableToReturn);
        if (qtyToReturn <= 0) continue;

        line.returnedQuantity = (line.returnedQuantity || 0) + qtyToReturn;
        orderModified = true;

        const updated = await Product.findOneAndUpdate(
          { _id: line.product, 'variants._id': line.variantId },
          { $inc: { 'variants.$.stock': qtyToReturn } },
          { returnDocument: 'after' },
        );
        if (updated) {
          await StockMovement.create({
            product: line.product,
            variantId: line.variantId,
            sku: line.sku,
            delta: qtyToReturn,
            stockAfter: updated.variants.id(line.variantId).stock,
            reason: 'return',
            order: order._id,
            by: staff._id,
            note: updatedTicket.ticketNumber,
          });
        }
      }
      if (orderModified) await order.save();
    }
  }

  // If a return request is completed, execute the real refund on the paid order
  if (status === EXCHANGE_STATUS.COMPLETED && updatedTicket.type === 'return') {
    const order = await Order.findById(updatedTicket.order);
    if (order && order.payment.method !== 'card' && order.payment.status === PAYMENT_STATUS.PAID) {
      const refundAmount = updatedTicket.items.reduce((sum, item) => {
        const line = order.items.id(item.orderItemId);
        if (!line) return sum;
        const safeQty = Math.min(item.quantity, line.quantity);
        return sum + (line.price * safeQty);
      }, 0);
      order.payment.status = PAYMENT_STATUS.REFUNDED;
      order.payment.refund = {
        amount: Math.min(order.total, refundAmount > 0 ? refundAmount : order.total),
        reason: updatedTicket.reason || 'Returned merchandise',
        reference: updatedTicket.ticketNumber,
        refundedAt: new Date(),
        by: staff._id,
      };
      await order.save();
    }
  }

  notify({
    user: updatedTicket.user,
    type: 'exchange',
    title: `Your ${updatedTicket.type} request ${updatedTicket.ticketNumber} is ${status}`,
    body: resolutionNote,
    link: '/account/orders',
  });
  return updatedTicket;
};
