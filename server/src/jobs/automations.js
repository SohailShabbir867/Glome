import { reconcileCards } from '../services/stripe.service.js';
import { Cart } from '../models/Cart.model.js';
import { Order } from '../models/Order.model.js';
import { Product } from '../models/Product.model.js';
import { User } from '../models/User.model.js';
import { AutomationRun } from '../models/AutomationRun.model.js';
import { ORDER_STATUS } from '../constants/orderStatus.js';
import { ROLES, USER_STATUS } from '../constants/roles.js';
import { getSettings } from '../services/settings.service.js';
import { createPersonalCoupon } from '../services/coupon.service.js';
import { dispatchDueCampaigns } from '../services/campaign.service.js';
import { getCart } from '../services/account.service.js';
import { getOverview, getBreakdowns } from '../services/analytics.service.js';
import {
  sendAbandonedCartEmail,
  sendLowStockAlert,
  sendReviewRequest,
  sendWeeklyDigest,
  sendWinBackEmail,
} from '../services/email/email.service.js';
import { notify } from '../services/notification.service.js';
import { logger } from '../utils/logger.js';

const HOUR = 3600000;
const DAY = 24 * HOUR;

const adminEmails = async () =>
  (await User.find({ role: { $in: [ROLES.ADMIN, ROLES.SUPER_ADMIN] }, status: USER_STATUS.ACTIVE }).select('email').lean()).map((u) => u.email);

// ---- The jobs. Each returns how many things it processed. -------------------------------------

// Customers who put items in the bag, then left. One reminder, with a small incentive.
const abandonedCart = async (settings) => {
  if (!settings.automation.abandonedCart) return { skipped: 'turned off' };
  const cutoff = new Date(Date.now() - settings.automation.abandonedCartAfterHours * HOUR);
  const oldest = new Date(Date.now() - 7 * DAY); // do not chase bags older than a week

  const candidates = await Cart.find({
    updatedAt: { $lt: cutoff, $gt: oldest },
    abandonedEmailSentAt: { $exists: false },
    'items.0': { $exists: true },
  }).limit(100);

  let processed = 0;
  for (const cart of candidates) {
    // Claim first: if another server already took this cart, update matches nothing.
    const claimed = await Cart.updateOne(
      { _id: cart._id, abandonedEmailSentAt: { $exists: false } },
      { abandonedEmailSentAt: new Date() },
    );
    if (claimed.modifiedCount === 0) continue;

    const user = await User.findById(cart.user);
    if (!user || !user.marketingOptIn || user.status !== USER_STATUS.ACTIVE) continue;

    const items = (await getCart(user._id)).filter((i) => i.stock > 0);
    if (items.length === 0) continue;

    const coupon = await createPersonalCoupon({ prefix: 'COMEBACK', percent: 5, days: 3, userId: user._id });
    await sendAbandonedCartEmail(user, items, coupon.code);
    processed += 1;
  }
  return { processed };
};

// Ask for a review a few days after delivery. One email per order.
const reviewRequests = async (settings) => {
  if (!settings.automation.reviewRequests) return { skipped: 'turned off' };
  const from = new Date(Date.now() - 30 * DAY);
  const to = new Date(Date.now() - settings.automation.reviewRequestAfterDays * DAY);

  const orders = await Order.find({
    status: ORDER_STATUS.DELIVERED,
    'tracking.deliveredAt': { $gte: from, $lte: to },
    reviewRequestSentAt: { $exists: false },
  }).limit(100);

  let processed = 0;
  for (const order of orders) {
    const claimed = await Order.updateOne(
      { _id: order._id, reviewRequestSentAt: { $exists: false } },
      { reviewRequestSentAt: new Date() },
    );
    if (claimed.modifiedCount === 0) continue;
    const user = await User.findById(order.user);
    if (!user || !user.marketingOptIn) continue;
    await sendReviewRequest(order, user);
    processed += 1;
  }
  return { processed };
};

// Bring back customers who stopped buying. At most one email per customer per 90 days.
const winBack = async (settings) => {
  if (!settings.automation.winBack) return { skipped: 'turned off' };
  const lastOrderBefore = new Date(Date.now() - settings.automation.winBackAfterDays * DAY);
  const notContactedSince = new Date(Date.now() - 90 * DAY);

  const users = await User.find({
    role: ROLES.CUSTOMER,
    status: USER_STATUS.ACTIVE,
    marketingOptIn: true,
    'stats.orderCount': { $gt: 0 },
    'stats.lastOrderAt': { $lt: lastOrderBefore },
    $or: [{ 'stats.winBackSentAt': { $exists: false } }, { 'stats.winBackSentAt': { $lt: notContactedSince } }],
  }).limit(100);

  let processed = 0;
  for (const user of users) {
    const claimed = await User.updateOne(
      { _id: user._id, $or: [{ 'stats.winBackSentAt': { $exists: false } }, { 'stats.winBackSentAt': { $lt: notContactedSince } }] },
      { 'stats.winBackSentAt': new Date() },
    );
    if (claimed.modifiedCount === 0) continue;
    const coupon = await createPersonalCoupon({ prefix: 'MISSYOU', percent: 15, days: 14, userId: user._id });
    await sendWinBackEmail(user, coupon.code);
    processed += 1;
  }
  return { processed };
};

// Morning heads-up about products that are low or sold out.
const lowStock = async (settings) => {
  if (!settings.automation.lowStockAlerts) return { skipped: 'turned off' };
  const products = await Product.aggregate([
    { $match: { isActive: true } },
    { $addFields: { totalStock: { $sum: '$variants.stock' } } },
    { $match: { $expr: { $lte: ['$totalStock', '$lowStockThreshold'] } } },
    { $sort: { totalStock: 1 } },
    { $limit: 25 },
    { $project: { name: 1, totalStock: 1 } },
  ]);
  if (products.length === 0) return { processed: 0 };

  const to = await adminEmails();
  await sendLowStockAlert(to, products);
  await notify({
    role: ROLES.ADMIN,
    type: 'stock',
    title: `${products.length} product${products.length > 1 ? 's' : ''} need restocking`,
    body: products.slice(0, 3).map((p) => p.name).join(', '),
    link: '/admin/inventory',
  });
  return { processed: products.length };
};

// Monday summary for the owner.
const weeklyDigest = async (settings) => {
  if (!settings.automation.weeklyDigest) return { skipped: 'turned off' };
  const [overview, breakdowns] = await Promise.all([getOverview('7d'), getBreakdowns('7d')]);
  const k = overview.kpis;
  await sendWeeklyDigest(await adminEmails(), {
    stats: { revenue: k.revenue.value, orders: k.orders.value, newCustomers: k.newCustomers.value },
    topProducts: breakdowns.topProducts.slice(0, 5),
  });
  return { processed: 1 };
};

const scheduledCampaigns = async () => ({ processed: await dispatchDueCampaigns() });

// Housekeeping: expired refresh tokens and reset links should not pile up.
const cleanup = async () => {
  const now = new Date();
  const a = await User.updateMany({ 'refreshTokens.expiresAt': { $lt: now } }, { $pull: { refreshTokens: { expiresAt: { $lt: now } } } });
  const b = await User.updateMany(
    { passwordResetExpires: { $lt: now } },
    { $unset: { passwordResetToken: 1, passwordResetExpires: 1 } },
  );
  return { processed: a.modifiedCount + b.modifiedCount };
};

// name -> definition. `cron` uses the standard 5-field syntax.
export const JOBS = {
  // Release stale reservations only after checking the actual provider status.
  cardReconciliation: {
    label: 'Card payment reconciliation',
    description: 'Checks overdue Stripe sessions and releases expired reservations.',
    cron: '*/10 * * * *',
    run: reconcileCards,
  },
  abandonedCart: {
    label: 'Abandoned bag reminders',
    description: 'Emails customers who left items in their bag, with a 5% code that expires in 3 days.',
    cron: '*/30 * * * *',
    run: abandonedCart,
    setting: 'abandonedCart',
  },
  reviewRequests: {
    label: 'Review requests',
    description: 'Asks customers for a review a few days after their order is delivered.',
    cron: '15 * * * *',
    run: reviewRequests,
    setting: 'reviewRequests',
  },
  winBack: {
    label: 'Win-back offers',
    description: 'Sends a 15% code to customers who have not ordered for a while.',
    cron: '0 10 * * *',
    run: winBack,
    setting: 'winBack',
  },
  lowStock: {
    label: 'Low stock alerts',
    description: 'Emails the owner a list of products that are low or sold out.',
    cron: '0 9 * * *',
    run: lowStock,
    setting: 'lowStockAlerts',
  },
  weeklyDigest: {
    label: 'Weekly sales digest',
    description: 'Sends the owner revenue, orders, new customers and best sellers every Monday.',
    cron: '0 8 * * 1',
    run: weeklyDigest,
    setting: 'weeklyDigest',
  },
  scheduledCampaigns: {
    label: 'Scheduled campaigns',
    description: 'Sends marketing campaigns when their scheduled time arrives.',
    cron: '* * * * *',
    run: scheduledCampaigns,
  },
  cleanup: {
    label: 'Security housekeeping',
    description: 'Removes expired sign-in sessions and password reset links.',
    cron: '30 3 * * *',
    run: cleanup,
  },
};

/** Runs one job and records the outcome. Never throws, so one failing job cannot stop the others. */
export const runJob = async (name) => {
  const job = JOBS[name];
  if (!job) throw new Error(`Unknown job: ${name}`);

  const started = Date.now();
  try {
    const settings = await getSettings();
    const result = await job.run(settings);
    const run = await AutomationRun.create({
      job: name,
      status: result.skipped ? 'skipped' : 'ok',
      processed: result.processed || 0,
      detail: result.skipped,
      durationMs: Date.now() - started,
    });
    return run;
  } catch (err) {
    logger.error(`Job ${name} failed:`, err);
    notify({
      role: ROLES.SUPER_ADMIN,
      type: 'system',
      title: `Automation job failed: ${job.label || name}`,
      body: err.message,
      link: '/admin/automations',
    }).catch(() => {});
    return AutomationRun.create({
      job: name,
      status: 'error',
      detail: err.message,
      durationMs: Date.now() - started,
    });
  }
};

