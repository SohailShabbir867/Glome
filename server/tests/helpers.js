// Shared setup for the integration tests. They run against a separate database
// (glome_test) on the local MongoDB, so they never touch development data.
process.env.NODE_ENV = 'test';
// Isolate payment state even when local development has live credentials.
process.env.STRIPE_MODE = 'off';
// Tests never enable live Firebase providers from a developer's environment file.
process.env.FIREBASE_GOOGLE_ENABLED = 'false';
process.env.FIREBASE_APPLE_ENABLED = 'false';
process.env.CRON_ENABLED = 'false';
process.env.MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/glome_test';
process.env.CLIENT_URL ||= 'http://localhost:5173';
process.env.JWT_ACCESS_SECRET ||= 'test-access-secret-test-access-secret-1234';
process.env.JWT_REFRESH_SECRET ||= 'test-refresh-secret-test-refresh-secret-1234';

import http from 'node:http';
import mongoose from 'mongoose';

const { env } = await import('../src/config/env.js');
// Isolate tests from real external services even when local .env files contain credentials.
for (const key of [
  'SMTP_HOST',
  'SMTP_USER',
  'SMTP_PASS',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET',
  'GEMINI_API_KEY',
]) {
  env[key] = '';
  process.env[key] = '';
}

const { default: app } = await import('../src/app.js');
const { connectDB, disconnectDB } = await import('../src/config/db.js');
const { ensureDefaults } = await import('../src/bootstrap.js');
const { User } = await import('../src/models/User.model.js');
const { Category } = await import('../src/models/Category.model.js');
const { Product } = await import('../src/models/Product.model.js');

export { User, Category, Product, mongoose };

let server;
let base;

const assertTestDatabase = () => {
  const dbName = mongoose.connection.name || '';
  if (!dbName.includes('test')) {
    throw new Error(`Refusing to drop non-test database "${dbName}". Check test import order so helpers.js loads first.`);
  }
};

export const startApp = async () => {
  await connectDB();
  assertTestDatabase();
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
  await ensureDefaults();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://127.0.0.1:${server.address().port}/api/v1`;
};

export const stopApp = async () => {
  await new Promise((resolve) => server.close(resolve));
  assertTestDatabase();
  await mongoose.connection.dropDatabase();
  await disconnectDB();
};

export const api = async (path, { token, method = 'GET', body, cookie, raw, headers = {} } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(cookie ? { cookie } : {}),
      ...headers,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (raw) return res;
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }
  return { status: res.status, headers: res.headers, ...json };
};

let counter = 0;
export const makeUser = async (role = 'customer', extra = {}) => {
  counter += 1;
  const uid = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  return User.create({
    name: `${role} user ${counter}`,
    email: `${role}${counter}_${uid}@test.com`,
    password: 'Passw0rd1',
    role,
    ...extra,
  });
};

export const loginAs = async (user, password = 'Passw0rd1') => {
  const res = await api('/auth/login', { method: 'POST', body: { email: user.email, password } });
  return res.data.accessToken;
};

export const makeProduct = async (overrides = {}) => {
  let category = await Category.findOne({ slug: 'test-category' });
  category ||= await Category.create({ name: 'Test Category' });
  counter += 1;
  const uid = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  return Product.create({
    name: `Test Shoe ${counter} ${uid}`,
    description: 'A product used only in tests',
    brand: 'Glome',
    category: category._id,
    price: 100,
    costPrice: 40,
    images: [{ url: 'https://example.com/a.jpg' }],
    variants: [
      { sku: `T${counter}-A-${uid}`, size: '42', color: { name: 'Black', hex: '#000000' }, stock: 10 },
      { sku: `T${counter}-B-${uid}`, size: '43', color: { name: 'Black', hex: '#000000' }, stock: 1 },
    ],
    ...overrides,
  });
};

export const address = {
  fullName: 'Test Buyer',
  phone: '+923001234567',
  line1: '12 Test Street',
  city: 'Lahore',
};
