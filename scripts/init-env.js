#!/usr/bin/env node
/**
 * Cross-platform Environment Initializer & Local Health Provisioner (LEAD-003 / INF-002)
 *
 * Ensures:
 * 1. Root .env and server/.env exist with secure cryptographic secrets.
 * 2. MongoDB connection is verified.
 * 3. Store catalogue (24 products) is verified/seeded.
 * 4. Super Admin owner account is verified/provisioned if credentials provided.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import mongoose from 'mongoose';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const SERVER_DIR = path.join(ROOT_DIR, 'server');
const ROOT_ENV_PATH = path.join(ROOT_DIR, '.env');
const ROOT_ENV_EXAMPLE = path.join(ROOT_DIR, '.env.docker.example');
const SERVER_ENV_PATH = path.join(SERVER_DIR, '.env');

console.log('\x1b[1m\x1b[36m[GLOME] Initializing local environment & security secrets...\x1b[0m');

// Helper to generate secure hex secret
const generateSecret = (bytes = 32) => crypto.randomBytes(bytes).toString('hex');

// 1. Ensure root .env exists
if (!fs.existsSync(ROOT_ENV_PATH)) {
  console.log('[1/4] Creating root .env from template...');
  let template = '';
  if (fs.existsSync(ROOT_ENV_EXAMPLE)) {
    template = fs.readFileSync(ROOT_ENV_EXAMPLE, 'utf8');
  } else {
    template = [
      'CLIENT_HOST_PORT=5717',
      'SERVER_HOST_PORT=5007',
      'MONGO_HOST_PORT=27019',
      'CLIENT_URL=http://localhost:5173',
      'APP_URL=http://localhost:5173',
      'MONGO_ROOT_USER=glome_admin',
      'MONGO_ROOT_PASSWORD=',
      'JWT_ACCESS_SECRET=',
      'JWT_REFRESH_SECRET=',
      'ADMIN_EMAIL=',
      'ADMIN_PASSWORD=',
      'ADMIN_NAME="Super Administrator"',
    ].join('\n');
  }

  const accessSecret = generateSecret(32);
  const refreshSecret = generateSecret(32);
  const mongoPass = generateSecret(16);

  template = template
    .replace(/^JWT_ACCESS_SECRET=.*$/m, `JWT_ACCESS_SECRET=${accessSecret}`)
    .replace(/^JWT_REFRESH_SECRET=.*$/m, `JWT_REFRESH_SECRET=${refreshSecret}`)
    .replace(/^MONGO_ROOT_PASSWORD=.*$/m, `MONGO_ROOT_PASSWORD=${mongoPass}`);

  fs.writeFileSync(ROOT_ENV_PATH, template, 'utf8');
  console.log('      ✓ Generated unique cryptographic secrets in root .env');
} else {
  console.log('[1/4] Root .env already exists.');
}

// 2. Ensure server/.env exists for local npm run dev
if (!fs.existsSync(SERVER_ENV_PATH)) {
  console.log('[2/4] Creating server/.env for local standalone execution...');
  const accessSecret = generateSecret(32);
  const refreshSecret = generateSecret(32);

  const serverEnvContent = [
    'NODE_ENV=development',
    'PORT=5000',
    'CLIENT_URL=http://localhost:5173',
    'APP_URL=http://localhost:5173',
    'MONGO_URI=mongodb://127.0.0.1:27017/glome',
    `JWT_ACCESS_SECRET=${accessSecret}`,
    `JWT_REFRESH_SECRET=${refreshSecret}`,
    'JWT_ACCESS_EXPIRES=15m',
    'JWT_REFRESH_EXPIRES=7d',
    'CRON_ENABLED=true',
    'ADMIN_EMAIL=',
    'ADMIN_PASSWORD=',
  ].join('\n');

  fs.writeFileSync(SERVER_ENV_PATH, serverEnvContent, 'utf8');
  console.log('      ✓ Generated server/.env with local standalone defaults.');
} else {
  console.log('[2/4] server/.env already exists.');
}

// 3. Connect to MongoDB and verify database & catalogue
console.log('[3/4] Checking local MongoDB connection and catalogue state...');
const localMongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/glome';

try {
  await mongoose.connect(localMongoUri, {
    serverSelectionTimeoutMS: 3000,
  });
  console.log('      ✓ Connected to MongoDB at ' + localMongoUri.replace(/mongodb:\/\/[^@]+@/, 'mongodb://***:***@'));

  // Dynamically import seedCatalogue and User
  const { seedCatalogue } = await import('../server/src/seed/seed-catalogue.js');
  const { User } = await import('../server/src/models/User.model.js');
  const { ROLES } = await import('../server/src/constants/roles.js');

  const seedResult = await seedCatalogue({ log: console });
  if (seedResult.seeded) {
    console.log(`      ✓ Seeded catalogue with ${seedResult.count} products.`);
  } else {
    console.log(`      ✓ Catalogue already populated (${seedResult.count} products present).`);
  }

  // 4. Verify Super Admin account
  console.log('[4/4] Verifying Super Admin account...');
  const superAdminCount = await User.countDocuments({ role: ROLES.SUPER_ADMIN });
  if (superAdminCount === 0) {
    const adminEmail = process.env.ADMIN_EMAIL;
    const adminPassword = process.env.ADMIN_PASSWORD;

    if (adminEmail && adminPassword) {
      await User.create({
        name: process.env.ADMIN_NAME || 'Super Administrator',
        email: adminEmail.toLowerCase().trim(),
        password: adminPassword,
        role: ROLES.SUPER_ADMIN,
        title: 'Super Administrator & Owner',
        status: 'active',
        isEmailVerified: true,
      });
      console.log(`      ✓ Created Super Admin account: ${adminEmail}`);
    } else {
      console.log('      ! No super_admin account found yet.');
      console.log('        To create one, run:');
      console.log('        npm run create-admin -w server -- --email="admin@glome.com" --password="YourSecurePassword123#"');
    }
  } else {
    console.log(`      ✓ Super Admin account verified (${superAdminCount} super_admin user(s) in database).`);
  }

  await mongoose.disconnect();
  console.log('\n\x1b[1m\x1b[32m[GLOME] Local environment verification complete! Ready for development.\x1b[0m\n');
} catch (err) {
  console.warn('\n\x1b[33m[!] MongoDB is not currently running locally or not reachable on ' + localMongoUri + '\x1b[0m');
  console.log('    To start MongoDB:');
  console.log('    - With Docker:   npm run docker:up');
  console.log('    - Or local service: mongod --dbpath .data/db --port 27017\n');
}
