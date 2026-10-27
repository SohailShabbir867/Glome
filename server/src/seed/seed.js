/**
 * Fills the database with a realistic demo store.
 *
 *   npm run seed -w server            adds demo data (skips if products already exist)
 *   npm run seed -w server -- --reset  wipes the store first, then seeds
 *
 * It generates ~4 months of order history, so the dashboards and analytics have real shapes
 * to draw. The random generator is seeded, so every run produces the same store.
 */
import { readFileSync } from 'node:fs';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { connectDB, disconnectDB } from '../config/db.js';
import { env, isProduction } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { ORDER_STATUS } from '../constants/orderStatus.js';
import { ROLES } from '../constants/roles.js';
import { ensureDefaults } from '../bootstrap.js';

import { User } from '../models/User.model.js';
import { Category } from '../models/Category.model.js';
import { Product } from '../models/Product.model.js';
import { Order } from '../models/Order.model.js';
import { Review } from '../models/Review.model.js';
import { Coupon } from '../models/Coupon.model.js';
import { Event } from '../models/Event.model.js';
import { Subscriber } from '../models/Subscriber.model.js';
import { ContactMessage } from '../models/ContactMessage.model.js';
import { Exchange } from '../models/Exchange.model.js';
import { Campaign } from '../models/Campaign.model.js';
import { EmailLog } from '../models/EmailLog.model.js';
import { Notification } from '../models/Notification.model.js';
import { StockMovement } from '../models/StockMovement.model.js';
import { Cart } from '../models/Cart.model.js';
import { AuditLog } from '../models/AuditLog.model.js';
import { AutomationRun } from '../models/AutomationRun.model.js';

const catalog = JSON.parse(readFileSync(new URL('./catalog.json', import.meta.url), 'utf8'));

// ---- Deterministic random numbers ----------------------------------------------------------
let seedState = 20260101;
const rand = () => {
  seedState |= 0;
  seedState = (seedState + 0x6d2b79f5) | 0;
  let t = Math.imul(seedState ^ (seedState >>> 15), 1 | seedState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const between = (a, b) => a + Math.floor(rand() * (b - a + 1));
const chance = (p) => rand() < p;
const weighted = (items, weightOf) => {
  const total = items.reduce((s, i) => s + weightOf(i), 0);
  let r = rand() * total;
  for (const item of items) {
    r -= weightOf(item);
    if (r <= 0) return item;
  }
  return items[items.length - 1];
};
const round2 = (n) => Math.round(n * 100) / 100;
const DAY = 86400000;

// ---- Demo accounts (Development & Testing only) --------------------------------------------------
export const DEMO = {
  admin: {
    email: process.env.ADMIN_EMAIL || 'admin@glome.com',
    password: process.env.ADMIN_PASSWORD || 'Admin@123456',
  },
  security: { email: process.env.DEMO_SECURITY_EMAIL || 'security@glome.com', password: process.env.DEMO_SECURITY_PASSWORD || 'Security@123' },
  sales: { email: process.env.DEMO_SALES_EMAIL || 'sales@glome.com', password: process.env.DEMO_SALES_PASSWORD || 'Sales@12345' },
  customer: { email: process.env.DEMO_CUSTOMER_EMAIL || 'customer@glome.com', password: process.env.DEMO_CUSTOMER_PASSWORD || 'Customer@123' },
};

const SALES_TEAM = [
  { name: 'Ali Raza', email: 'sales@glome.com', title: 'Lead Sales Representative', phone: '+92 300 1122334' },
  { name: 'Usman Khan', email: 'usman@glome.com', title: 'Senior Sales Representative', phone: '+92 301 4455667' },
  { name: 'Zainab Malik', email: 'zainab@glome.com', title: 'Sales Representative', phone: '+92 304 2233445' },
];

const FIRST = ['Ayesha', 'Bilal', 'Sara', 'Hamza', 'Fatima', 'Omar', 'Hira', 'Daniyal', 'Maryam', 'Talha', 'Noor', 'Saad', 'Iqra', 'Faisal', 'Zoya', 'Kamran', 'Anum', 'Waleed', 'Mahnoor', 'Shayan', 'Rabia', 'Adeel', 'Sana', 'Imran', 'Laiba', 'Haris', 'Amna', 'Junaid', 'Komal', 'Rizwan'];
const LAST = ['Khan', 'Ahmed', 'Malik', 'Sheikh', 'Butt', 'Qureshi', 'Siddiqui', 'Chaudhry', 'Raza', 'Hussain', 'Mirza', 'Javed', 'Iqbal', 'Farooq', 'Anwar'];
const CITIES = [
  ['Lahore', 'Punjab', '54000', 5],
  ['Karachi', 'Sindh', '75500', 5],
  ['Islamabad', 'ICT', '44000', 3],
  ['Rawalpindi', 'Punjab', '46000', 2],
  ['Faisalabad', 'Punjab', '38000', 2],
  ['Multan', 'Punjab', '60000', 1],
  ['Peshawar', 'KPK', '25000', 1],
];
const STREETS = ['Gulberg III', 'DHA Phase 5', 'Model Town', 'Clifton Block 4', 'F-7 Markaz', 'Satellite Town', 'Johar Town', 'Bahria Town', 'PECHS', 'Canal View'];

// ---- Catalog structure ---------------------------------------------------------------------------
const CATEGORY_TREE = {
  Shoes: ['Sneakers', 'Boots', 'Loafers'],
  Clothing: ['Tops', 'Outerwear', 'Dresses & Skirts', 'Bottoms'],
  Accessories: ['Bags', 'Watches & Eyewear', 'Caps & Wallets'],
};

const subCategoryOf = (name) => {
  const n = name.toLowerCase();
  if (/boots/.test(n)) return 'Boots';
  if (/loafers/.test(n)) return 'Loafers';
  if (/sneakers|tennis|trail shoes/.test(n)) return 'Sneakers';
  if (/jacket|bomber|coat/.test(n)) return 'Outerwear';
  if (/dress|skirt/.test(n)) return 'Dresses & Skirts';
  if (/trousers/.test(n)) return 'Bottoms';
  if (/handbag|backpack/.test(n)) return 'Bags';
  if (/watch|sunglasses/.test(n)) return 'Watches & Eyewear';
  if (/cap|wallet/.test(n)) return 'Caps & Wallets';
  return 'Tops';
};

const audienceOf = (p) => {
  if (p.category === 'men') return 'men';
  if (p.category === 'women') return 'women';
  if (/handbag/i.test(p.name)) return 'women';
  if (/wallet/i.test(p.name)) return 'men';
  return 'unisex';
};

const hex = (s) => (/^#[0-9a-f]{6}$/i.test(s) ? s : '#14211d');
const code = (s) => s.replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase();

// ---- Steps ----------------------------------------------------------------------------------------
const wipe = async () => {
  const models = [User, Category, Product, Order, Review, Coupon, Event, Subscriber, ContactMessage, Exchange, Campaign, EmailLog, Notification, StockMovement, Cart, AuditLog, AutomationRun];
  await Promise.all(models.map((m) => m.deleteMany({})));
  logger.info('Existing data removed');
};

const seedCategories = async () => {
  const map = new Map();
  let order = 0;
  for (const [parentName, kids] of Object.entries(CATEGORY_TREE)) {
    let parent = await Category.findOne({ name: parentName });
    if (!parent) {
      parent = await Category.create({ name: parentName, sortOrder: order++, description: `${parentName} for everyday life` });
    }
    map.set(parentName, parent);
    for (const kid of kids) {
      let kidCategory = await Category.findOne({ name: kid });
      if (!kidCategory) {
        kidCategory = await Category.create({ name: kid, parent: parent._id, sortOrder: order++ });
      }
      map.set(kid, kidCategory);
    }
  }
  return map;
};

const seedProducts = async (categories, adminId) => {
  const docs = catalog.map((p, idx) => {
    const sub = subCategoryOf(p.name);
    const discountPercent = p.salePrice < p.price ? Math.round((1 - p.salePrice / p.price) * 100) : 0;
    const variants = [];
    for (const size of p.sizes) {
      for (const color of p.colors) {
        variants.push({
          sku: `GL${String(idx + 1).padStart(2, '0')}-${code(size)}${size.replace(/\D/g, '')}-${code(color.name)}`,
          size,
          color: { name: color.name, hex: hex(color.hex) },
          stock: 0, // filled in after orders are generated, so numbers stay consistent
        });
      }
    }
    return {
      name: p.name,
      slug: p.slug,
      description: p.description,
      brand: p.brand,
      category: categories.get(sub)._id,
      audience: audienceOf(p),
      price: p.price,
      costPrice: round2(p.price * (0.42 + rand() * 0.18)),
      discountPercent,
      images: [{ url: p.image, alt: p.name }, ...(p.secondaryImage ? [{ url: p.secondaryImage, alt: `${p.name} detail` }] : [])],
      variants,
      specifications: Object.fromEntries(p.features.map((f, i) => [`Feature ${i + 1}`, f])),
      tags: [p.category, sub.toLowerCase(), p.brand.toLowerCase()],
      isFeatured: p.isBestSeller,
      isTrending: Boolean(p.isTrending || idx < 6 || idx % 4 === 0),
      lowStockThreshold: 8,
      createdBy: adminId,
      createdAt: new Date(Date.now() - between(20, 160) * DAY),
    };
  });
  return Product.insertMany(docs);
};

const seedUsers = async () => {
  const hash = async (pw) => bcrypt.hash(pw, 10);
  const [adminPw, secPw, salesPw, customerPw] = await Promise.all([
    hash(DEMO.admin.password),
    hash(DEMO.security.password),
    hash(DEMO.sales.password),
    hash(DEMO.customer.password),
  ]);

  let admin = await User.findOne({ email: DEMO.admin.email });
  let adminId;
  if (!admin) {
    const res = await User.collection.insertOne({
      name: 'Sohail Shabbir',
      email: DEMO.admin.email,
      password: adminPw,
      role: ROLES.SUPER_ADMIN,
      title: 'Super Administrator & Owner',
      phone: '+92 300 9988112',
      status: 'active',
      isEmailVerified: true,
      marketingOptIn: false,
      addresses: [],
      wishlist: [],
      stats: { orderCount: 0, totalSpent: 0 },
      createdAt: new Date(Date.now() - 200 * DAY),
      updatedAt: new Date(),
    });
    adminId = res.insertedId;
  } else {
    adminId = admin._id;
  }

  const existingSec = await User.findOne({ email: DEMO.security.email });
  if (!existingSec) {
    await User.collection.insertOne({
      name: 'Tariq Mehmood',
      email: DEMO.security.email,
      password: secPw,
      role: ROLES.SECURITY,
      title: 'Chief Security Officer',
      phone: '+92 300 1234567',
      status: 'active',
      isEmailVerified: true,
      marketingOptIn: false,
      addresses: [],
      wishlist: [],
      stats: { orderCount: 0, totalSpent: 0 },
      createdAt: new Date(Date.now() - 180 * DAY),
      updatedAt: new Date(),
    });
  }

  const sales = [];
  for (const s of SALES_TEAM) {
    const existingSales = await User.findOne({ email: s.email });
    if (!existingSales) {
      const r = await User.collection.insertOne({
        ...s, password: salesPw, role: ROLES.SALES, status: 'active', isEmailVerified: true, marketingOptIn: false,
        addresses: [], wishlist: [], stats: { orderCount: 0, totalSpent: 0 }, createdAt: new Date(Date.now() - 150 * DAY), updatedAt: new Date(),
      });
      sales.push(r.insertedId);
    } else {
      sales.push(existingSales._id);
    }
  }

  const customers = [];
  const used = new Set([DEMO.customer.email]);
  const total = 48;
  for (let i = 0; i < total; i += 1) {
    const isDemo = i === 0;
    const first = isDemo ? 'Ayesha' : pick(FIRST);
    const last = isDemo ? 'Khan' : pick(LAST);
    let email = isDemo ? DEMO.customer.email : `${first}.${last}${between(1, 99)}@example.com`.toLowerCase();
    while (!isDemo && used.has(email)) email = `${first}.${last}${between(1, 999)}@example.com`.toLowerCase();
    used.add(email);
    const [city, state, postalCode] = weighted(CITIES, (c) => c[3]);
    // Signups spread over the last ~150 days, a bit more recently.
    const joined = new Date(Date.now() - Math.floor((1 - Math.pow(rand(), 1.6)) * 150 * DAY));
    customers.push({
      name: `${first} ${last}`,
      email,
      password: customerPw,
      phone: `+92 3${between(0, 4)}${between(0, 9)} ${between(1000000, 9999999)}`,
      role: ROLES.CUSTOMER,
      status: 'active',
      isEmailVerified: true,
      marketingOptIn: chance(0.78),
      wishlist: [],
      addresses: [{ label: 'Home', fullName: `${first} ${last}`, phone: `+92 3${between(0, 4)}${between(0, 9)} ${between(1000000, 9999999)}`, line1: `House ${between(1, 400)}, ${pick(STREETS)}`, city, state, postalCode, country: 'Pakistan', isDefault: true }],
      stats: { orderCount: 0, totalSpent: 0 },
      createdAt: joined,
      updatedAt: joined,
    });
  }
  await User.deleteMany({ email: { $in: customers.map((c) => c.email) } });
  const result = await User.collection.insertMany(customers);
  const ids = Object.values(result.insertedIds);
  return { adminId, salesIds: sales, customers: customers.map((c, i) => ({ ...c, _id: ids[i] })) };
};

const statusForAge = (ageDays) => {
  const r = rand();
  if (ageDays > 12) return r < 0.86 ? ORDER_STATUS.DELIVERED : r < 0.94 ? ORDER_STATUS.CANCELLED : ORDER_STATUS.RETURNED;
  if (ageDays > 6) return r < 0.72 ? ORDER_STATUS.DELIVERED : r < 0.82 ? ORDER_STATUS.OUT_FOR_DELIVERY : r < 0.9 ? ORDER_STATUS.SHIPPED : ORDER_STATUS.CANCELLED;
  if (ageDays > 2) return r < 0.4 ? ORDER_STATUS.SHIPPED : r < 0.6 ? ORDER_STATUS.PROCESSING : r < 0.78 ? ORDER_STATUS.DELIVERED : r < 0.9 ? ORDER_STATUS.CONFIRMED : ORDER_STATUS.CANCELLED;
  return r < 0.45 ? ORDER_STATUS.PENDING : r < 0.75 ? ORDER_STATUS.CONFIRMED : r < 0.93 ? ORDER_STATUS.PROCESSING : ORDER_STATUS.SHIPPED;
};

const PATH = [ORDER_STATUS.PENDING, ORDER_STATUS.CONFIRMED, ORDER_STATUS.PROCESSING, ORDER_STATUS.SHIPPED, ORDER_STATUS.OUT_FOR_DELIVERY, ORDER_STATUS.DELIVERED];

const hourFor = () => weighted([9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 0], (h) => (h >= 19 && h <= 22 ? 5 : h >= 11 && h <= 14 ? 4 : h === 0 ? 1 : 2));

const seedOrders = async ({ products, users }) => {
  const HISTORY_DAYS = 120;
  const sold = new Map(); // `${productId}:${variantId}` -> quantity
  const orders = [];
  const buyers = users.customers.map((c) => ({ ...c, weight: chance(0.25) ? 4 : 1 }));
  const orderCounts = new Map();

  // Best sellers get picked more often.
  const popularity = products.map((p, i) => ({ p, w: catalog[i].isBestSeller ? 4 : 1 + Math.floor(catalog[i].reviewsCount / 60) }));

  let seq = 10000;
  for (let day = HISTORY_DAYS; day >= 0; day -= 1) {
    const date = new Date(Date.now() - day * DAY);
    const dow = date.getUTCDay();
    const growth = 1 + ((HISTORY_DAYS - day) / HISTORY_DAYS) * 1.4;
    const weekend = dow === 5 || dow === 6 ? 1.35 : dow === 0 ? 1.1 : 1;
    const count = Math.max(0, Math.round(1.6 * growth * weekend * (0.6 + rand() * 0.9)));

    for (let n = 0; n < count; n += 1) {
      // Only customers who had joined by that day can order.
      const eligible = buyers.filter((b) => b.createdAt <= date);
      if (eligible.length === 0) continue;
      const customer = weighted(eligible, (b) => b.weight);
      const createdAt = new Date(date);
      createdAt.setUTCHours(hourFor(), between(0, 59), between(0, 59));
      if (createdAt > new Date()) continue;

      const lineCount = weighted([1, 2, 3], (k) => (k === 1 ? 5 : k === 2 ? 3 : 1));
      const chosen = new Set();
      const items = [];
      for (let k = 0; k < lineCount; k += 1) {
        const { p } = weighted(popularity, (x) => x.w);
        if (chosen.has(p._id.toString())) continue;
        chosen.add(p._id.toString());
        const variant = pick(p.variants);
        const quantity = chance(0.18) ? 2 : 1;
        const price = round2(p.price * (1 - p.discountPercent / 100));
        items.push({ _id: new mongoose.Types.ObjectId(), product: p._id, variantId: variant._id, name: p.name, slug: p.slug, image: p.images[0].url, sku: variant.sku, size: variant.size, color: variant.color.name, price, cost: p.costPrice, quantity });
      }
      if (items.length === 0) continue;

      const status = statusForAge(day);
      const subtotal = round2(items.reduce((s, i) => s + i.price * i.quantity, 0));
      const usedCoupon = chance(0.14);
      const discount = usedCoupon ? round2(subtotal * 0.1) : 0;
      const shippingFee = subtotal - discount >= 75 ? 0 : 5;
      const total = round2(subtotal - discount + shippingFee);
      const address = customer.addresses[0];
      const method = weighted(['cod', 'card', 'bank_transfer'], (m) => (m === 'cod' ? 6 : m === 'card' ? 3 : 1));

      // History follows the real order path, up to the current status.
      const reachedIdx = status === ORDER_STATUS.CANCELLED ? (chance(0.5) ? 0 : 1) : status === ORDER_STATUS.RETURNED ? PATH.length - 1 : PATH.indexOf(status);
      const assignedTo = reachedIdx >= 1 || status === ORDER_STATUS.CANCELLED ? weighted(users.salesIds, () => 1) : undefined;
      const statusHistory = PATH.slice(0, reachedIdx + 1).map((s, idx) => ({ status: s, at: new Date(createdAt.getTime() + idx * (6 + rand() * 20) * 3600000), by: idx > 0 ? assignedTo : customer._id }));
      if (status === ORDER_STATUS.CANCELLED) statusHistory.push({ status, at: new Date(createdAt.getTime() + 8 * 3600000), by: assignedTo || customer._id, note: 'Customer asked to cancel' });
      if (status === ORDER_STATUS.RETURNED) statusHistory.push({ status, at: new Date(createdAt.getTime() + 9 * DAY), by: assignedTo });

      const shipped = reachedIdx >= 3 && status !== ORDER_STATUS.CANCELLED;
      const delivered = status === ORDER_STATUS.DELIVERED || status === ORDER_STATUS.RETURNED;
      const deliveredAt = delivered ? new Date(createdAt.getTime() + between(3, 6) * DAY) : undefined;

      seq += between(1, 4);
      const ymd = `${String(createdAt.getUTCFullYear()).slice(2)}${String(createdAt.getUTCMonth() + 1).padStart(2, '0')}${String(createdAt.getUTCDate()).padStart(2, '0')}`;
      orders.push({
        _id: new mongoose.Types.ObjectId(),
        orderNumber: `GL-${ymd}-${seq}`,
        user: customer._id,
        items,
        shippingAddress: { fullName: address.fullName, phone: address.phone, line1: address.line1, city: address.city, state: address.state, postalCode: address.postalCode, country: 'Pakistan' },
        status,
        statusHistory,
        payment: {
          method,
          status: status === ORDER_STATUS.CANCELLED ? 'failed' : status === ORDER_STATUS.RETURNED ? 'refunded' : delivered || (method !== 'cod' && reachedIdx >= 1) ? 'paid' : 'pending',
          paidAt: delivered ? deliveredAt : undefined,
        },
        subtotal, discount, shippingFee, tax: 0, total,
        couponCode: usedCoupon ? 'WELCOME10' : undefined,
        tracking: shipped ? { courier: pick(['TCS', 'Leopards', 'M&P', 'PostEx']), trackingNumber: `${pick(['TCS', 'LEO', 'MNP'])}${between(10000000, 99999999)}`, shippedAt: new Date(createdAt.getTime() + 2 * DAY), deliveredAt } : undefined,
        assignedTo,
        createdAt,
        updatedAt: statusHistory[statusHistory.length - 1].at,
      });

      if (status !== ORDER_STATUS.CANCELLED && status !== ORDER_STATUS.RETURNED) {
        for (const it of items) sold.set(`${it.product}:${it.variantId}`, (sold.get(`${it.product}:${it.variantId}`) || 0) + it.quantity);
      }
      if (status !== ORDER_STATUS.CANCELLED && status !== ORDER_STATUS.RETURNED) {
        const cur = orderCounts.get(customer._id.toString()) || { count: 0, spent: 0, last: null };
        cur.count += 1;
        cur.spent = round2(cur.spent + total);
        cur.last = !cur.last || createdAt > cur.last ? createdAt : cur.last;
        orderCounts.set(customer._id.toString(), cur);
      }
    }
  }

  await Order.collection.insertMany(orders.map((o) => ({ ...o })));

  // Customer value stats follow the real orders.
  await Promise.all(
    [...orderCounts.entries()].map(([id, s]) =>
      User.collection.updateOne({ _id: new mongoose.Types.ObjectId(id) }, { $set: { 'stats.orderCount': s.count, 'stats.totalSpent': s.spent, 'stats.lastOrderAt': s.last } }),
    ),
  );
  return { orders, sold };
};

// Stock = what is still on the shelf now. A few products are deliberately low or sold out so the alerts have content.
const seedStock = async (products, sold) => {
  const lowSet = new Set([2, 11, 17].map((i) => products[i]._id.toString()));
  const outSet = new Set([5].map((i) => products[i]._id.toString()));
  const movements = [];

  for (const p of products) {
    for (const v of p.variants) {
      const key = `${p._id}:${v._id}`;
      const soldQty = sold.get(key) || 0;
      let remaining = between(12, 45);
      if (lowSet.has(p._id.toString())) remaining = chance(0.5) ? between(0, 4) : between(2, 8);
      if (outSet.has(p._id.toString())) remaining = 0;
      v.stock = remaining;
      movements.push({
        product: p._id, variantId: v._id, sku: v.sku, delta: remaining + soldQty, stockAfter: remaining + soldQty, reason: 'initial',
        createdAt: new Date(Date.now() - 125 * DAY),
      });
    }
    p.soldCount = p.variants.reduce((s, v) => s + (sold.get(`${p._id}:${v._id}`) || 0), 0);
    await Product.updateOne({ _id: p._id }, { variants: p.variants, soldCount: p.soldCount });
  }
  await StockMovement.collection.insertMany(movements);
};

const REVIEW_TEXT = [
  [5, 'Exactly what I hoped for', 'Great quality for the price. The fit is true to size and it arrived well packed.'],
  [5, 'Love it', 'Wore it the day it arrived and got compliments straight away. Would buy again.'],
  [4, 'Very good', 'Looks and feels better than the photos. Delivery took a day longer than I expected.'],
  [4, 'Solid purchase', 'Comfortable and well made. I would go half a size up next time.'],
  [5, 'Worth every rupee', 'Stitching is neat and the material feels premium. Happy with this one.'],
  [3, 'Decent', 'Good product, but the colour is a little different from the pictures.'],
  [4, 'Nice fit', 'Runs slightly large but the quality is there. Customer support was helpful with sizing.'],
  [2, 'Not for me', 'The size was off and the exchange took longer than I would like.'],
];

const seedReviews = async ({ orders, users }) => {
  const reviews = [];
  const seen = new Set();
  for (const o of orders) {
    if (o.status !== ORDER_STATUS.DELIVERED || !chance(0.42)) continue;
    const it = pick(o.items);
    const key = `${it.product}:${o.user}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const [rating, title, body] = weighted(REVIEW_TEXT, (r) => (r[0] === 5 ? 5 : r[0] === 4 ? 4 : r[0] === 3 ? 1.5 : 0.8));
    reviews.push({ product: it.product, user: o.user, rating, title, body, verifiedPurchase: true, isApproved: true, createdAt: new Date(o.tracking.deliveredAt.getTime() + between(1, 8) * DAY), updatedAt: new Date() });
  }
  const valid = reviews.filter((r) => r.createdAt <= new Date());
  if (valid.length) await Review.collection.insertMany(valid);

  const agg = await Review.aggregate([{ $group: { _id: '$product', avg: { $avg: '$rating' }, count: { $sum: 1 } } }]);
  await Promise.all(agg.map((a) => Product.updateOne({ _id: a._id }, { ratingAverage: Math.round(a.avg * 10) / 10, ratingCount: a.count })));
  void users;
};

const seedEvents = async ({ products, orders }) => {
  const events = [];
  const total = orders.length;
  const sessions = total * 24;
  for (let i = 0; i < sessions; i += 1) {
    const sessionId = `seed-${i}-${between(100000, 999999)}`;
    const when = new Date(Date.now() - Math.floor(rand() * 90) * DAY - between(0, 86000) * 1000);
    const p = pick(products);
    events.push({ type: 'product_view', product: p._id, sessionId, createdAt: when });
    if (chance(0.3)) events.push({ type: 'product_view', product: pick(products)._id, sessionId, createdAt: when });
    if (chance(0.17)) {
      events.push({ type: 'add_to_cart', product: p._id, sessionId, createdAt: when });
      if (chance(0.55)) events.push({ type: 'begin_checkout', sessionId, createdAt: when });
    }
  }
  await Event.collection.insertMany(events);
};

const seedMarketing = async ({ users, orders }) => {
  const adminId = users.adminId;
  const now = Date.now();

  await Coupon.insertMany([
    { code: 'SUMMER20', description: 'Summer sale: 20% off, up to 40', type: 'percent', value: 20, maxDiscount: 40, minOrderAmount: 50, usageLimit: 200, usedCount: 37, expiresAt: new Date(now + 30 * DAY), createdBy: adminId },
    { code: 'FLAT10', description: '10 off orders over 80', type: 'fixed', value: 10, minOrderAmount: 80, usageLimit: 100, usedCount: 12, expiresAt: new Date(now + 60 * DAY), createdBy: adminId },
    { code: 'VIP25', description: 'Thank-you for our best customers', type: 'percent', value: 25, perUserLimit: 2, usedCount: 4, expiresAt: new Date(now + 90 * DAY), createdBy: adminId },
    { code: 'EIDSALE', description: 'Expired seasonal offer', type: 'percent', value: 15, usedCount: 58, expiresAt: new Date(now - 40 * DAY), isActive: false, createdBy: adminId },
  ]);

  const emails = ['hello', 'fashion.fan', 'style.daily', 'karachi.shopper', 'lahore.deals', 'sneakerhead92', 'weekend.wear', 'mira.k', 'joe.m', 'bargain.bee'];
  await Subscriber.insertMany(emails.map((e, i) => ({ email: `${e}@example.com`, source: i % 3 === 0 ? 'footer' : 'popup', status: i === 9 ? 'unsubscribed' : 'subscribed', createdAt: new Date(now - between(2, 90) * DAY) })));

  const sentCampaign = (name, subject, daysAgo, recipients, sent) => ({
    name, subject, headline: subject, body: 'New season pieces just landed.\n\nSee what is new before your size sells out.',
    ctaLabel: 'Shop the collection', ctaUrl: `${env.APP_URL}/shop?sort=newest`, segment: 'all', status: 'sent', sentAt: new Date(now - daysAgo * DAY),
    stats: { recipients, sent, failed: recipients - sent }, createdBy: adminId, createdAt: new Date(now - (daysAgo + 1) * DAY),
  });
  await Campaign.insertMany([
    sentCampaign('Autumn arrivals', 'Autumn is here: new arrivals inside', 18, 52, 51),
    sentCampaign('Weekend flash sale', 'This weekend only: 20% off with SUMMER20', 6, 56, 56),
    { name: 'Loyalty thank-you', subject: 'A thank-you for our best customers', headline: 'You are one of our best', body: 'As a thank-you, enjoy 25% off your next order with the code below.', couponCode: 'VIP25', segment: 'vip', status: 'draft', createdBy: adminId },
  ]);

  const recent = orders.slice(-30);
  await EmailLog.insertMany([
    ...recent.map((o) => ({ to: users.customers.find((c) => c._id.equals(o.user))?.email || 'customer@example.com', subject: `Order ${o.orderNumber} confirmed`, type: 'order_confirmation', status: 'simulated', createdAt: o.createdAt })),
    { to: 'ayesha.k@example.com', subject: 'You left something in your bag', type: 'abandoned_cart', status: 'simulated', createdAt: new Date(now - 2 * DAY) },
    { to: 'bilal.t@example.com', subject: 'We saved something for you', type: 'win_back', status: 'simulated', createdAt: new Date(now - 3 * DAY) },
  ]);

  const names = users.customers.slice(1, 6);
  await ContactMessage.insertMany([
    { name: names[0].name, email: names[0].email, subject: 'Size exchange', message: 'I ordered a size 9 but it runs small. Can I swap for a 10? My order arrived on Monday.', status: 'open', createdAt: new Date(now - 3 * 3600000) },
    { name: names[1].name, email: names[1].email, subject: 'Delivery to another city', message: 'Do you deliver to Sialkot, and how long does it normally take?', status: 'open', createdAt: new Date(now - 20 * 3600000) },
    { name: names[2].name, email: names[2].email, subject: 'Bulk order for a team', message: 'We are looking to order 15 caps for our football club. Is there a discount for bulk orders?', status: 'replied', replies: [{ body: 'Hi! Yes, orders of 10 or more get 12% off. Send us the colours you want and we will prepare a quote.', by: users.salesIds[0], at: new Date(now - 1 * DAY) }], createdAt: new Date(now - 2 * DAY) },
  ]);

  const delivered = orders.filter((o) => o.status === ORDER_STATUS.DELIVERED && now - o.tracking.deliveredAt.getTime() < 12 * DAY).slice(0, 4);
  await Exchange.insertMany(
    delivered.map((o, i) => ({
      ticketNumber: `EX-${300100 + i}`, order: o._id, user: o.user, type: i % 3 === 2 ? 'return' : 'exchange',
      items: [{ orderItemId: o.items[0]._id || new mongoose.Types.ObjectId(), name: o.items[0].name, quantity: 1 }],
      reason: pick(['Size is too small', 'Colour is different from the photos', 'Ordered the wrong size', 'Defect near the stitching']),
      desiredSize: pick(['M', 'L', 'US 10', 'US 9']), status: ['requested', 'approved', 'requested', 'received'][i],
      createdAt: new Date(now - (i + 1) * DAY),
    })),
  );

  await Notification.insertMany([
    { role: ROLES.ADMIN, type: 'stock', title: 'Several products need restocking', body: 'Check the inventory page for low and sold-out sizes.', link: '/admin/inventory' },
    { role: ROLES.SALES, type: 'order', title: 'New orders are waiting to be confirmed', link: '/sales/orders' },
  ]);
};

const run = async () => {
  if (isProduction && !process.env.ALLOW_PROD_SEED) {
    logger.error('Refusing to seed mock order history into production. Use "npm run seed:catalogue" to seed catalogue items, or set ALLOW_PROD_SEED=true to override.');
    process.exit(1);
  }

  await connectDB();
  const reset = process.argv.includes('--reset');
  if (reset) await wipe();
  else if (await Product.exists({})) {
    logger.info('Products already exist. Run with --reset to rebuild the demo store.');
    await disconnectDB();
    return;
  }

  await ensureDefaults();
  logger.info('Seeding demo store...');

  const users = await seedUsers();
  const categories = await seedCategories();
  const products = await seedProducts(categories, users.adminId);
  const { orders, sold } = await seedOrders({ products, users });
  await seedStock(products, sold);
  await seedReviews({ orders, users });
  await seedEvents({ products, orders });
  await seedMarketing({ users, orders });

  logger.info(`Done: ${products.length} products, ${orders.length} orders, ${users.customers.length} customers.`);
  logger.info('---- Demo logins ----');
  logger.info(`Owner (admin):  ${DEMO.admin.email} / ${DEMO.admin.password}`);
  logger.info(`Sales:          ${DEMO.sales.email} / ${DEMO.sales.password}`);
  logger.info(`Customer:       ${DEMO.customer.email} / ${DEMO.customer.password}`);
  await disconnectDB();
};

run().catch(async (err) => {
  logger.error('Seed failed:', err);
  await disconnectDB().catch(() => {});
  process.exit(1);
});
