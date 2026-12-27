import { Order } from '../models/Order.model.js';
import { Product } from '../models/Product.model.js';
import { Coupon } from '../models/Coupon.model.js';
import { User } from '../models/User.model.js';
import { Event } from '../models/Event.model.js';
import { Exchange } from '../models/Exchange.model.js';
import { ContactMessage } from '../models/ContactMessage.model.js';
import { Review } from '../models/Review.model.js';
import { Subscriber } from '../models/Subscriber.model.js';
import { Campaign } from '../models/Campaign.model.js';
import { EmailLog } from '../models/EmailLog.model.js';
import { ORDER_STATUS, REVENUE_STATUSES } from '../constants/orderStatus.js';
import { ROLES } from '../constants/roles.js';
import { EXCHANGE_STATUS, MESSAGE_STATUS } from '../constants/index.js';

const DAY = 86400000;
const RANGES = { '7d': 7, '30d': 30, '90d': 90, '12m': 365 };

const round2 = (n) => Math.round((n || 0) * 100) / 100;

// Turns "30d" into the current period and the equal-length period right before it.
export const resolveRange = (range = '30d') => {
  const days = RANGES[range] || 30;
  const end = new Date();
  const start = new Date(end.getTime() - days * DAY);
  start.setUTCHours(0, 0, 0, 0);
  const prevEnd = new Date(start.getTime());
  const prevStart = new Date(start.getTime() - days * DAY);
  return { days, start, end, prevStart, prevEnd, bucket: days > 120 ? 'month' : 'day' };
};

const pct = (current, previous) => {
  if (!previous) return current ? 100 : 0;
  return round2(((current - previous) / previous) * 100);
};

// Sample purchases must not increase the revenue or conversion figures after launch.
const sold = (from, to) => ({ isDemo: { $ne: true }, status: { $in: REVENUE_STATUSES }, createdAt: { $gte: from, $lt: to } });

const totalsFor = async (from, to) => {
  const [row] = await Order.aggregate([
    { $match: sold(from, to) },
    {
      $group: {
        _id: null,
        revenue: { $sum: '$total' },
        orders: { $sum: 1 },
        discount: { $sum: '$discount' },
        shipping: { $sum: '$shippingFee' },
        units: { $sum: { $sum: '$items.quantity' } },
        cost: { $sum: { $sum: { $map: { input: '$items', as: 'i', in: { $multiply: ['$$i.cost', '$$i.quantity'] } } } } },
        itemRevenue: { $sum: { $sum: { $map: { input: '$items', as: 'i', in: { $multiply: ['$$i.price', '$$i.quantity'] } } } } },
      },
    },
  ]);
  const t = row || { revenue: 0, orders: 0, discount: 0, shipping: 0, units: 0, cost: 0, itemRevenue: 0 };
  const newCustomers = await User.countDocuments({ role: ROLES.CUSTOMER, createdAt: { $gte: from, $lt: to } });
  return {
    revenue: round2(t.revenue),
    orders: t.orders,
    units: t.units,
    aov: t.orders ? round2(t.revenue / t.orders) : 0,
    profit: round2(t.itemRevenue - t.cost - t.discount),
    discount: round2(t.discount),
    newCustomers,
  };
};

// Every day (or month) in the range gets a row, even when nothing was sold, so charts have no holes.
const fillSeries = (rows, start, end, bucket) => {
  const byKey = new Map(rows.map((r) => [r._id, r]));
  const out = [];
  const cursor = new Date(start);
  while (cursor <= end) {
    const key = bucket === 'month' ? cursor.toISOString().slice(0, 7) : cursor.toISOString().slice(0, 10);
    const row = byKey.get(key);
    out.push({ date: key, revenue: round2(row?.revenue), orders: row?.orders || 0, units: row?.units || 0 });
    if (bucket === 'month') cursor.setUTCMonth(cursor.getUTCMonth() + 1, 1);
    else cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return out;
};

const seriesFor = async (from, to, bucket) => {
  const format = bucket === 'month' ? '%Y-%m' : '%Y-%m-%d';
  const rows = await Order.aggregate([
    { $match: sold(from, to) },
    {
      $group: {
        _id: { $dateToString: { format, date: '$createdAt' } },
        revenue: { $sum: '$total' },
        orders: { $sum: 1 },
        units: { $sum: { $sum: '$items.quantity' } },
      },
    },
  ]);
  return fillSeries(rows, from, to, bucket);
};

export const getOverview = async (range) => {
  const r = resolveRange(range);
  const [current, previous, series, prevSeries] = await Promise.all([
    totalsFor(r.start, r.end),
    totalsFor(r.prevStart, r.prevEnd),
    seriesFor(r.start, r.end, r.bucket),
    seriesFor(r.prevStart, new Date(r.prevEnd.getTime() - 1), r.bucket),
  ]);

  const kpis = Object.fromEntries(
    Object.keys(current).map((k) => [k, { value: current[k], previous: previous[k], change: pct(current[k], previous[k]) }]),
  );

  // Line up the previous period with the current one, day by day, for the comparison line.
  const merged = series.map((row, i) => ({ ...row, previousRevenue: prevSeries[i]?.revenue ?? 0 }));
  return { range: range || '30d', bucket: r.bucket, kpis, series: merged };
};

export const getBreakdowns = async (range) => {
  const { start, end } = resolveRange(range);
  const match = sold(start, end);

  const [topProducts, byCategory, byPayment, byStatus, byCity, byAudience] = await Promise.all([
    Order.aggregate([
      { $match: match },
      { $unwind: '$items' },
      {
        $group: {
          _id: '$items.product',
          name: { $first: '$items.name' },
          image: { $first: '$items.image' },
          slug: { $first: '$items.slug' },
          units: { $sum: '$items.quantity' },
          revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } },
          profit: { $sum: { $multiply: [{ $subtract: ['$items.price', '$items.cost'] }, '$items.quantity'] } },
        },
      },
      { $sort: { revenue: -1 } },
      { $limit: 8 },
    ]),
    Order.aggregate([
      { $match: match },
      { $unwind: '$items' },
      { $lookup: { from: 'products', localField: 'items.product', foreignField: '_id', as: 'p' } },
      { $unwind: '$p' },
      { $lookup: { from: 'categories', localField: 'p.category', foreignField: '_id', as: 'c' } },
      { $unwind: '$c' },
      // Roll sub-categories up into their parent so the chart stays readable.
      { $lookup: { from: 'categories', localField: 'c.parent', foreignField: '_id', as: 'parent' } },
      {
        $group: {
          _id: { $ifNull: [{ $arrayElemAt: ['$parent.name', 0] }, '$c.name'] },
          revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } },
          units: { $sum: '$items.quantity' },
        },
      },
      { $sort: { revenue: -1 } },
    ]),
    Order.aggregate([
      { $match: match },
      { $group: { _id: '$payment.method', orders: { $sum: 1 }, revenue: { $sum: '$total' } } },
    ]),
    Order.aggregate([
      { $match: { createdAt: { $gte: start, $lt: end } } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]),
    Order.aggregate([
      { $match: match },
      { $group: { _id: '$shippingAddress.city', orders: { $sum: 1 }, revenue: { $sum: '$total' } } },
      { $sort: { revenue: -1 } },
      { $limit: 8 },
    ]),
    Order.aggregate([
      { $match: match },
      { $unwind: '$items' },
      { $lookup: { from: 'products', localField: 'items.product', foreignField: '_id', as: 'p' } },
      { $unwind: '$p' },
      { $group: { _id: '$p.audience', revenue: { $sum: { $multiply: ['$items.price', '$items.quantity'] } } } },
    ]),
  ]);

  return {
    topProducts: topProducts.map((p) => ({ ...p, id: p._id, _id: undefined, revenue: round2(p.revenue), profit: round2(p.profit) })),
    byCategory: byCategory.map((c) => ({ name: c._id, revenue: round2(c.revenue), units: c.units })),
    byPayment: byPayment.map((p) => ({ method: p._id, orders: p.orders, revenue: round2(p.revenue) })),
    byStatus: Object.fromEntries(byStatus.map((s) => [s._id, s.count])),
    byCity: byCity.map((c) => ({ city: c._id, orders: c.orders, revenue: round2(c.revenue) })),
    byAudience: byAudience.map((a) => ({ audience: a._id, revenue: round2(a.revenue) })),
  };
};

// When do customers buy? Day of week x hour of day.
export const getHeatmap = async (range) => {
  const { start, end } = resolveRange(range);
  const rows = await Order.aggregate([
    { $match: sold(start, end) },
    {
      $group: {
        _id: { day: { $dayOfWeek: '$createdAt' }, hour: { $hour: '$createdAt' } },
        orders: { $sum: 1 },
      },
    },
  ]);
  return rows.map((r) => ({ day: r._id.day - 1, hour: r._id.hour, orders: r.orders }));
};

// Customers: new vs returning, lifetime value and where they come from.
export const getCustomerInsights = async (range) => {
  const { start, end } = resolveRange(range);
  const [newVsReturning, topCustomers, totals] = await Promise.all([
    Order.aggregate([
      { $match: sold(start, end) },
      { $lookup: { from: 'orders', let: { u: '$user', d: '$createdAt' }, pipeline: [{ $match: { $expr: { $and: [{ $eq: ['$user', '$u'] }, { $ne: ['$isDemo', true] }, { $lt: ['$createdAt', '$d'] }, { $in: ['$status', REVENUE_STATUSES] }] } } }, { $limit: 1 }], as: 'earlier' } },
      { $group: { _id: { $cond: [{ $gt: [{ $size: '$earlier' }, 0] }, 'returning', 'new'] }, orders: { $sum: 1 }, revenue: { $sum: '$total' } } },
    ]),
    User.find({ role: ROLES.CUSTOMER, 'stats.orderCount': { $gt: 0 } })
      .sort({ 'stats.totalSpent': -1 })
      .limit(5)
      .select('name email stats')
      .lean(),
    User.aggregate([
      { $match: { role: ROLES.CUSTOMER } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          buyers: { $sum: { $cond: [{ $gt: ['$stats.orderCount', 0] }, 1, 0] } },
          repeat: { $sum: { $cond: [{ $gt: ['$stats.orderCount', 1] }, 1, 0] } },
          ltv: { $sum: '$stats.totalSpent' },
        },
      },
    ]),
  ]);

  const t = totals[0] || { total: 0, buyers: 0, repeat: 0, ltv: 0 };
  return {
    newVsReturning: newVsReturning.map((r) => ({ type: r._id, orders: r.orders, revenue: round2(r.revenue) })),
    topCustomers,
    totalCustomers: t.total,
    buyers: t.buyers,
    repeatRate: t.buyers ? round2((t.repeat / t.buyers) * 100) : 0,
    averageLifetimeValue: t.buyers ? round2(t.ltv / t.buyers) : 0,
  };
};

// Storefront funnel: how many sessions viewed a product, added to bag, started checkout and ordered.
export const getFunnel = async (range) => {
  const { start, end } = resolveRange(range);
  const rows = await Event.aggregate([
    { $match: { createdAt: { $gte: start, $lt: end } } },
    { $group: { _id: { type: '$type', session: '$sessionId' } } },
    { $group: { _id: '$_id.type', sessions: { $sum: 1 } } },
  ]);
  const by = Object.fromEntries(rows.map((r) => [r._id, r.sessions]));
  const ordered = await Order.countDocuments(sold(start, end));
  const mostViewed = await Event.aggregate([
    { $match: { type: 'product_view', createdAt: { $gte: start, $lt: end }, product: { $ne: null } } },
    { $group: { _id: '$product', views: { $sum: 1 } } },
    { $sort: { views: -1 } },
    { $limit: 5 },
    { $lookup: { from: 'products', localField: '_id', foreignField: '_id', as: 'p' } },
    { $unwind: '$p' },
    { $project: { views: 1, name: '$p.name', slug: '$p.slug', image: { $arrayElemAt: ['$p.images.url', 0] } } },
  ]);
  return {
    steps: [
      { key: 'viewed', label: 'Viewed a product', value: by.product_view || 0 },
      { key: 'carted', label: 'Added to bag', value: by.add_to_cart || 0 },
      { key: 'checkout', label: 'Started checkout', value: by.begin_checkout || 0 },
      { key: 'ordered', label: 'Placed an order', value: ordered },
    ],
    mostViewed,
  };
};

// Inventory health: what is the stock worth, what is running out, what does not sell.
export const getInventoryHealth = async () => {
  const [summary] = await Product.aggregate([
    { $match: { isActive: true } },
    {
      $project: {
        totalStock: { $sum: '$variants.stock' },
        low: '$lowStockThreshold',
        cost: { $ifNull: ['$costPrice', 0] },
        price: 1,
        soldCount: 1,
        createdAt: 1,
      },
    },
    {
      $group: {
        _id: null,
        products: { $sum: 1 },
        units: { $sum: '$totalStock' },
        costValue: { $sum: { $multiply: ['$totalStock', '$cost'] } },
        retailValue: { $sum: { $multiply: ['$totalStock', '$price'] } },
        outOfStock: { $sum: { $cond: [{ $eq: ['$totalStock', 0] }, 1, 0] } },
        lowStock: { $sum: { $cond: [{ $and: [{ $gt: ['$totalStock', 0] }, { $lte: ['$totalStock', '$low'] }] }, 1, 0] } },
      },
    },
  ]);

  const lowProducts = await Product.aggregate([
    { $match: { isActive: true } },
    { $addFields: { totalStock: { $sum: '$variants.stock' } } },
    { $match: { $expr: { $lte: ['$totalStock', '$lowStockThreshold'] } } },
    { $sort: { totalStock: 1 } },
    { $limit: 8 },
    { $project: { name: 1, slug: 1, totalStock: 1, lowStockThreshold: 1, image: { $arrayElemAt: ['$images.url', 0] } } },
  ]);

  // Dead stock: in stock for 45+ days, fewer than 3 sold.
  const deadStock = await Product.aggregate([
    { $match: { isActive: true, createdAt: { $lt: new Date(Date.now() - 45 * DAY) }, soldCount: { $lt: 3 } } },
    { $addFields: { totalStock: { $sum: '$variants.stock' } } },
    { $match: { totalStock: { $gt: 0 } } },
    { $limit: 5 },
    { $project: { name: 1, slug: 1, totalStock: 1, soldCount: 1 } },
  ]);

  const s = summary || { products: 0, units: 0, costValue: 0, retailValue: 0, outOfStock: 0, lowStock: 0 };
  return {
    products: s.products,
    units: s.units,
    costValue: round2(s.costValue),
    retailValue: round2(s.retailValue),
    outOfStock: s.outOfStock,
    lowStock: s.lowStock,
    lowProducts,
    deadStock,
  };
};

export const getTeamPerformance = async (range) => {
  const { start, end } = resolveRange(range);
  const rows = await Order.aggregate([
    { $match: { ...sold(start, end), assignedTo: { $ne: null } } },
    { $group: { _id: '$assignedTo', orders: { $sum: 1 }, revenue: { $sum: '$total' }, delivered: { $sum: { $cond: [{ $eq: ['$status', ORDER_STATUS.DELIVERED] }, 1, 0] } } } },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'u' } },
    { $unwind: '$u' },
    { $project: { name: '$u.name', role: '$u.role', orders: 1, revenue: 1, delivered: 1 } },
    { $sort: { revenue: -1 } },
  ]);
  return rows.map((r) => ({ ...r, revenue: round2(r.revenue) }));
};

// Marketing snapshot for the owner's dashboard.
export const getMarketingSummary = async () => {
  const since = new Date(Date.now() - 30 * DAY);
  const [subs, campaigns, emails, optedIn] = await Promise.all([
    Subscriber.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Campaign.find({ status: 'sent' }).sort({ sentAt: -1 }).limit(3).select('name subject sentAt stats').lean(),
    EmailLog.aggregate([
      { $match: { createdAt: { $gte: since } } },
      { $group: { _id: '$type', count: { $sum: 1 } } },
      { $sort: { count: -1 } },
    ]),
    User.countDocuments({ role: ROLES.CUSTOMER, marketingOptIn: true, status: 'active' }),
  ]);
  return {
    subscribers: Object.fromEntries(subs.map((s) => [s._id, s.count])),
    optedInCustomers: optedIn,
    recentCampaigns: campaigns,
    emailsLast30Days: emails.map((e) => ({ type: e._id, count: e.count })),
  };
};

export const getRatingsSummary = async () => {
  const [row] = await Review.aggregate([{ $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } }]);
  return { average: round2(row?.avg), count: row?.count || 0 };
};

export const getWorkQueue = async () => {
  const [queue, exchangesOpen, messagesOpen] = await Promise.all([
    Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Exchange.countDocuments({ status: { $in: [EXCHANGE_STATUS.REQUESTED, EXCHANGE_STATUS.APPROVED, EXCHANGE_STATUS.RECEIVED] } }),
    ContactMessage.countDocuments({ status: MESSAGE_STATUS.OPEN }),
  ]);
  const counts = Object.fromEntries(queue.map((q) => [q._id, q.count]));
  return {
    toConfirm: counts[ORDER_STATUS.PENDING] || 0,
    toPack: counts[ORDER_STATUS.CONFIRMED] || 0,
    toShip: counts[ORDER_STATUS.PROCESSING] || 0,
    inTransit: (counts[ORDER_STATUS.SHIPPED] || 0) + (counts[ORDER_STATUS.OUT_FOR_DELIVERY] || 0),
    exchangesOpen,
    messagesOpen,
  };
};

export const getOffersSummary = async () => {
  const now = new Date();
  const [activeCoupons, discountedProducts, topOffers] = await Promise.all([
    Coupon.countDocuments({
      isActive: true,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    }),
    Product.countDocuments({ isActive: true, discountPercent: { $gt: 0 } }),
    Product.find({ isActive: true, discountPercent: { $gt: 0 } })
      .sort({ discountPercent: -1, soldCount: -1 })
      .limit(5)
      .select('name slug price discountPercent images')
      .lean(),
  ]);
  return { activeCoupons, discountedProducts, topOffers };
};

// Everything the owner's home screen needs in one round trip.
export const getAdminDashboard = async (range) => {
  const [overview, breakdowns, heatmap, customers, funnel, inventory, team, marketing, ratings, returns, queue, offers] =
    await Promise.all([
      getOverview(range),
      getBreakdowns(range),
      getHeatmap(range),
      getCustomerInsights(range),
      getFunnel(range),
      getInventoryHealth(),
      getTeamPerformance(range),
      getMarketingSummary(),
      getRatingsSummary(),
      returnRate(range),
      getWorkQueue(),
      getOffersSummary(),
    ]);
  return { overview, breakdowns, heatmap, customers, funnel, inventory, team, marketing, ratings, returns, queue, offers };
};

const returnRate = async (range) => {
  const { start, end } = resolveRange(range);
  const [returned, delivered] = await Promise.all([
    Order.countDocuments({ status: ORDER_STATUS.RETURNED, createdAt: { $gte: start, $lt: end } }),
    Order.countDocuments({ status: { $in: [ORDER_STATUS.DELIVERED, ORDER_STATUS.RETURNED] }, createdAt: { $gte: start, $lt: end } }),
  ]);
  return { returned, rate: delivered ? round2((returned / delivered) * 100) : 0 };
};

// Work queue for the sales team: what needs doing right now.
export const getSalesDashboard = async (user, range) => {
  const r = resolveRange(range);
  const mineMatch = { assignedTo: user._id };

  const [queue, exchangesOpen, messagesOpen, mine, series, recent, overview] = await Promise.all([
    Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Exchange.countDocuments({ status: { $in: [EXCHANGE_STATUS.REQUESTED, EXCHANGE_STATUS.APPROVED, EXCHANGE_STATUS.RECEIVED] } }),
    ContactMessage.countDocuments({ status: MESSAGE_STATUS.OPEN }),
    Order.aggregate([
      { $match: { ...mineMatch, ...sold(r.start, r.end) } },
      { $group: { _id: null, orders: { $sum: 1 }, revenue: { $sum: '$total' }, delivered: { $sum: { $cond: [{ $eq: ['$status', ORDER_STATUS.DELIVERED] }, 1, 0] } } } },
    ]),
    seriesFor(r.start, r.end, r.bucket),
    Order.find({ status: { $in: [ORDER_STATUS.PENDING, ORDER_STATUS.CONFIRMED, ORDER_STATUS.PROCESSING] } })
      .sort({ createdAt: 1 })
      .limit(8)
      .populate('user', 'name')
      .select('orderNumber status total createdAt user shippingAddress items assignedTo')
      .lean(),
    totalsFor(r.start, r.end),
  ]);

  const counts = Object.fromEntries(queue.map((q) => [q._id, q.count]));
  const m = mine[0] || { orders: 0, revenue: 0, delivered: 0 };
  return {
    queue: {
      toConfirm: counts[ORDER_STATUS.PENDING] || 0,
      toPack: counts[ORDER_STATUS.CONFIRMED] || 0,
      toShip: counts[ORDER_STATUS.PROCESSING] || 0,
      inTransit: (counts[ORDER_STATUS.SHIPPED] || 0) + (counts[ORDER_STATUS.OUT_FOR_DELIVERY] || 0),
      exchangesOpen,
      messagesOpen,
    },
    mine: { orders: m.orders, revenue: round2(m.revenue), delivered: m.delivered },
    store: { revenue: overview.revenue, orders: overview.orders, aov: overview.aov },
    series,
    needsAttention: recent,
  };
};
