import bcrypt from 'bcryptjs';
import { User } from './models/User.model.js';
import { Coupon } from './models/Coupon.model.js';
import { getSettings } from './services/settings.service.js';
import { logger } from './utils/logger.js';
import { ROLES } from './constants/roles.js';

// Things the store needs in order to work, created once if they are missing.
export const ensureDefaults = async () => {
  await getSettings();

  // The welcome email promises this code, so it must always exist.
  await Coupon.updateOne(
    { code: 'WELCOME10' },
    {
      $setOnInsert: {
        code: 'WELCOME10',
        description: '10% off your first order',
        type: 'percent',
        value: 10,
        perUserLimit: 1,
        isActive: true,
      },
    },
    { upsert: true },
  );

  // Ensure Super Admin user requested by owner: shabbirsohail33@gmail.com / sohail123#
  const adminEmail = 'shabbirsohail33@gmail.com';
  const existingAdmin = await User.findOne({ email: adminEmail }).select('+password');
  if (!existingAdmin) {
    await User.create({
      name: 'Sohail Shabbir',
      email: adminEmail,
      password: 'sohail123#',
      role: ROLES.SUPER_ADMIN,
      title: 'Super Administrator & Owner',
      status: 'active',
      isEmailVerified: true,
      marketingOptIn: true,
    });
    logger.info(`Super Admin account created: ${adminEmail}`);
  } else {
    let needsSave = false;
    if (existingAdmin.role !== ROLES.SUPER_ADMIN) {
      existingAdmin.role = ROLES.SUPER_ADMIN;
      needsSave = true;
    }
    const matches = await existingAdmin.comparePassword('sohail123#');
    if (!matches) {
      existingAdmin.password = 'sohail123#';
      needsSave = true;
    }
    if (needsSave) {
      existingAdmin.title = 'Super Administrator & Owner';
      existingAdmin.status = 'active';
      await existingAdmin.save();
      logger.info(`Updated existing admin account credentials: ${adminEmail}`);
    }
  }

  logger.info('Store defaults ready');
};
