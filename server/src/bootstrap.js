import { Coupon } from './models/Coupon.model.js';
import { getSettings } from './services/settings.service.js';
import { logger } from './utils/logger.js';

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
  logger.info('Store defaults ready');
};
