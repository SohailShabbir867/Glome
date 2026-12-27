import Stripe from 'stripe';
import { env } from '../config/env.js';
import { Order } from '../models/Order.model.js';
import { ApiError } from '../utils/ApiError.js';

// The shop uses two-decimal prices. Unsupported currencies and incomplete configuration stay offline.
export function cardEnabled(currency = 'USD') {
  const mode = env.STRIPE_MODE;
  return ['test', 'live'].includes(mode) &&
    (mode !== 'test' || env.NODE_ENV !== 'production') &&
    (mode !== 'live' || env.APP_URL.startsWith('https://')) &&
    Boolean(env.STRIPE_SECRET_KEY?.startsWith('sk_' + mode + '_') && env.STRIPE_WEBHOOK_SECRET?.startsWith('whsec_')) &&
    ['usd', 'pkr', 'eur', 'gbp', 'cad', 'aud', 'aed'].includes(currency.toLowerCase());
}

const client = () => new Stripe(env.STRIPE_SECRET_KEY, { maxNetworkRetries: 1, timeout: 10000 });
const cents = (amount) => Math.round(amount * 100);

// Calculate the amount from the reserved order, including tax, shipping and the coupon.
export function checkoutParams(order) {
  const id = String(order._id);
  const metadata = { glomeOrderId: id };
  const returnUrl = new URL('/account/orders/' + id, env.APP_URL).href;
  return {
    mode: 'payment', payment_method_types: ['card'], client_reference_id: id,
    metadata, payment_intent_data: { metadata },
    // Fixed expiry and parameters keep retries for one order idempotent.
    expires_at: Math.floor(order.createdAt.getTime() / 1000) + 3600,
    success_url: returnUrl + '?checkout=returned', cancel_url: returnUrl,
    line_items: [{ quantity: 1, price_data: {
      currency: order.payment.currency, unit_amount: cents(order.total),
      product_data: { name: 'GLOME order ' + order.orderNumber },
    } }],
  };
}

// Never return a payment URL to another customer, or start a second session for the same order.
export async function startCheckout(userId, id, provider) {
  const pending = { _id: id, user: userId, status: 'pending', 'payment.method': 'card', 'payment.status': 'pending' };
  const order = await Order.findOne(pending);
  if (!order) throw ApiError.notFound('Unpaid card order not found');
  if (!cardEnabled(order.payment.currency) || order.payment.mode !== env.STRIPE_MODE) {
    throw ApiError.conflict('Card payments are unavailable.');
  }
  const stripe = provider || client();
  let session;
  try {
    if (order.payment.sessionId) {
      session = await stripe.checkout.sessions.retrieve(order.payment.sessionId);
    } else {
      if (Date.now() - order.createdAt.getTime() > 29 * 60000) throw ApiError.conflict('This checkout window has closed.');
      session = await stripe.checkout.sessions.create(checkoutParams(order), { idempotencyKey: 'glome-' + id });
      const result = await Order.updateOne({ ...pending, $or: [
        { 'payment.sessionId': { $exists: false } }, { 'payment.sessionId': session.id },
      ] }, { $set: { 'payment.sessionId': session.id } });
      // A cancelled order must never expose a newly minted link.
      if (!result.matchedCount) throw ApiError.conflict('This order is no longer awaiting payment.');
    }
  } catch (err) {
    if (err.isOperational) throw err;
    throw ApiError.badGateway('Stripe could not open checkout. Please retry from the order page.');
  }
  if (session.status !== 'open' || !session.url?.startsWith('https://checkout.stripe.com/')) {
    throw ApiError.conflict('This session has closed. Check the payment status on your order.');
  }
  return { url: session.url };
}

// Verify the original request bytes before inspecting an event. Redirects never mark orders paid.
export function verifyStripeEvent(body, signature) {
  if (!cardEnabled()) throw ApiError.notFound();
  try {
    return client().webhooks.constructEvent(body, signature, env.STRIPE_WEBHOOK_SECRET);
  } catch {
    throw ApiError.badRequest('Invalid Stripe signature');
  }
}

export async function handleStripeEvent(event) {
  if (event.livemode !== (env.STRIPE_MODE === 'live')) return;
  const session = event.data.object;
  // Only a successful full refund from Stripe can unlock a paid card cancellation.
  if (event.type === 'refund.created' || event.type === 'refund.updated') {
    if (session.status !== 'succeeded' || !session.payment_intent) return;
    const order = await Order.findOne({ 'payment.method': 'card', 'payment.reference': session.payment_intent,
      'payment.mode': env.STRIPE_MODE, 'payment.status': 'paid', 'payment.currency': session.currency });
    if (!order || cents(order.total) !== session.amount) return;
    await Order.updateOne({ _id: order._id, 'payment.status': 'paid' }, { $set: {
      'payment.status': 'refunded', 'payment.refund': { reference: session.id, refundedAt: new Date(), amount: order.total, reason: 'Stripe refund' },
    } });
    return;
  }
  if (!['checkout.session.completed', 'checkout.session.expired'].includes(event.type)) return;
  const id = session.metadata?.glomeOrderId;
  if (!/^[a-f0-9]{24}$/.test(id || '') || session.client_reference_id !== id || !session.id) return;
  const match = { _id: id, status: 'pending', 'payment.method': 'card', 'payment.status': 'pending',
    'payment.sessionId': session.id, 'payment.mode': env.STRIPE_MODE };
  const order = await Order.findOne(match);
  if (!order) return; // Duplicate delivery or event for another store.
  if (event.type === 'checkout.session.expired' && session.status === 'expired') {
    const { changeStatus } = await import('./order.service.js');
    await changeStatus(id, { status: 'cancelled', cancelReason: 'Card checkout expired' }, null, session.id);
    return;
  }
  if (event.type !== 'checkout.session.completed' || session.payment_status !== 'paid') return;
  if (session.amount_total !== cents(order.total) || session.currency !== order.payment.currency ||
      session.mode !== 'payment' || !session.payment_intent) throw ApiError.conflict('Stripe order mismatch');
  await Order.updateOne(match, { $set: { 'payment.status': 'paid', 'payment.paidAt': new Date(),
    'payment.reference': session.payment_intent } });
}

// Reconcile abandoned attempts after an hour, including failed session creation and missed deliveries.
export async function reconcileCards() {
  if (!cardEnabled()) return { processed: 0 };
  const overdue = await Order.find({ status: 'pending', 'payment.method': 'card', 'payment.mode': env.STRIPE_MODE,
    'payment.status': 'pending', createdAt: { $lte: new Date(Date.now() - 65 * 60000) } }).limit(20);
  const { changeStatus } = await import('./order.service.js');
  for (const order of overdue) {
    if (!order.payment.sessionId) {
      await changeStatus(order._id, { status: 'cancelled', cancelReason: 'Card checkout never started' }, null);
      continue;
    }
    const session = await client().checkout.sessions.retrieve(order.payment.sessionId);
    if (session.status === 'open') continue;
    await handleStripeEvent({ livemode: session.livemode, data: { object: session },
      type: session.status === 'expired' ? 'checkout.session.expired' : 'checkout.session.completed' });
  }
  return { processed: overdue.length };
}
