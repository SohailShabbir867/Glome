import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { validate } from '../middlewares/validate.middleware.js';
import { protect, authorize, optionalAuth } from '../middlewares/auth.middleware.js';
import { ROLES } from '../constants/roles.js';
import * as ctrl from '../controllers/analytics.controller.js';

const router = Router();

const trackLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many events' },
});

router.post('/track', trackLimiter, optionalAuth, validate({ body: ctrl.trackBody }), ctrl.track);

router.get(
  '/staff/analytics/admin',
  protect,
  authorize(ROLES.ADMIN),
  validate({ query: ctrl.rangeQuery }),
  ctrl.adminDashboard,
);
router.get(
  '/staff/analytics/sales',
  protect,
  authorize(ROLES.SALES, ROLES.ADMIN),
  validate({ query: ctrl.rangeQuery }),
  ctrl.salesDashboard,
);
router.get(
  '/staff/analytics/overview',
  protect,
  authorize(ROLES.SALES, ROLES.ADMIN),
  validate({ query: ctrl.rangeQuery }),
  ctrl.overview,
);

export default router;
