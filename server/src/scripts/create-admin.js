import { connectDB, disconnectDB } from '../config/db.js';
import { User } from '../models/User.model.js';
import { ROLES } from '../constants/roles.js';
import { logger } from '../utils/logger.js';

const email = process.env.ADMIN_EMAIL || process.argv.find((arg) => arg.startsWith('--email='))?.split('=')[1];
const password = process.env.ADMIN_PASSWORD || process.argv.find((arg) => arg.startsWith('--password='))?.split('=')[1];
const name = process.env.ADMIN_NAME || process.argv.find((arg) => arg.startsWith('--name='))?.split('=')[1] || 'Super Administrator';
const resetPassword = process.env.RESET_PASSWORD === 'true' || process.argv.includes('--reset-password');

if (!email || !password) {
  console.error('Error: ADMIN_EMAIL and ADMIN_PASSWORD must be provided via environment variables or CLI flags.');
  console.error('Usage:');
  console.error('  ADMIN_EMAIL="admin@domain.com" ADMIN_PASSWORD="securePassword123#" npm run create-admin');
  console.error('  or: node src/scripts/create-admin.js --email=admin@domain.com --password=securePassword123# [--name="Owner Name"] [--reset-password]');
  process.exit(1);
}

if (password.length < 8) {
  console.error('Error: ADMIN_PASSWORD must be at least 8 characters long.');
  process.exit(1);
}

const run = async () => {
  await connectDB();
  const normalizedEmail = email.toLowerCase().trim();
  let user = await User.findOne({ email: normalizedEmail }).select('+password');

  if (!user) {
    user = await User.create({
      name,
      email: normalizedEmail,
      password,
      role: ROLES.SUPER_ADMIN,
      title: 'Super Administrator & Owner',
      status: 'active',
      isEmailVerified: true,
      marketingOptIn: false,
    });
    logger.info(`Super Admin successfully created: ${normalizedEmail}`);
  } else {
    user.role = ROLES.SUPER_ADMIN;
    user.status = 'active';
    user.isEmailVerified = true;
    user.mustChangePassword = false;
    user.loginAttempts = 0;
    user.lockUntil = null;
    if (resetPassword) {
      user.password = password;
      logger.info(`Password updated for existing user: ${normalizedEmail}`);
    } else {
      logger.info(`Existing user promoted to Super Admin without changing password: ${normalizedEmail}`);
    }
    await user.save();
  }

  await disconnectDB();
  process.exit(0);
};

run().catch(async (err) => {
  console.error('Failed to create/update admin:', err);
  try {
    await disconnectDB();
  } catch {}
  process.exit(1);
});
