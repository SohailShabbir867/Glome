import { User } from './models/User.model.js';
import { Product } from './models/Product.model.js';
import { Coupon } from './models/Coupon.model.js';
import { getSettings } from './services/settings.service.js';
import { resumeSendingCampaigns } from './services/campaign.service.js';
import { verifyConnection } from './services/email/mailer.js';
import { logger } from './utils/logger.js';
import { ROLES } from './constants/roles.js';
import { seedCatalogue } from './seed/seed-catalogue.js';
import { env } from './config/env.js';
import { syncKnowledgeBase } from './services/rag.service.js';

// Things the store needs in order to work, created once if they are missing.
export const ensureDefaults = async () => {
  await getSettings();

  // Verify SMTP connection in background without blocking startup
  verifyConnection().catch(() => {});

  // Resume any campaigns that were interrupted mid-send on server restart
  await resumeSendingCampaigns().catch((err) => {
    logger.warn(`Could not resume sending campaigns: ${err.message}`);
  });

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

  // Provision initial Super Admin ONCE if environment variables are provided and no super_admin exists.
  // We NEVER overwrite existing passwords on server reboot.
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;
  if (adminEmail && adminPassword) {
    const existingSuperAdmin = await User.findOne({ role: ROLES.SUPER_ADMIN });
    if (!existingSuperAdmin) {
      const emailLower = adminEmail.toLowerCase().trim();
      const existingUser = await User.findOne({ email: emailLower });
      if (!existingUser) {
        await User.create({
          name: process.env.ADMIN_NAME || 'Super Administrator',
          email: emailLower,
          password: adminPassword,
          role: ROLES.SUPER_ADMIN,
          title: 'Super Administrator & Owner',
          status: 'active',
          isEmailVerified: true,
          marketingOptIn: false,
        });
        logger.info(`Initial Super Admin account provisioned from environment: ${emailLower}`);
      }
    }
  }

  // In production and development, guarantee that the 24-product catalogue is never empty.
  if (process.env.NODE_ENV !== 'test') {
    try {
      const result = await seedCatalogue({ log: logger });
      if (result.seeded) {
        logger.info(`Initial store catalogue seeded with ${result.count} products.`);
      }
    } catch (err) {
      logger.warn(`Could not verify store catalogue on startup: ${err.message}`);
    }
  }

  // Ensure initial products have isTrending flag set if none exist yet
  try {
    const trendingCount = await Product.countDocuments({ isTrending: true });
    if (trendingCount === 0) {
      const candidates = await Product.find({ isActive: true })
        .sort({ soldCount: -1, ratingAverage: -1 })
        .limit(6)
        .select('_id')
        .lean();
      if (candidates.length > 0) {
        await Product.updateMany(
          { _id: { $in: candidates.map((c) => c._id) } },
          { $set: { isTrending: true } }
        );
        logger.info(`Initialized ${candidates.length} trending products for homepage`);
      }
    }
  } catch (err) {
    logger.warn(`Could not verify trending products on startup: ${err.message}`);
  }

  // Warm up Gemini RAG vector embeddings in the background (non-blocking)
  if (process.env.NODE_ENV !== 'test' && env.GEMINI_API_KEY) {
    syncKnowledgeBase().catch((err) => {
      logger.warn(`[RAG] Initial knowledge base sync skipped: ${err.message}`);
    });
  }

  logger.info('Store defaults ready');
};
