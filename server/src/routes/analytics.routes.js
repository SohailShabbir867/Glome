import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { validate } from '../middlewares/validate.middleware.js';
import { protect, authorize, optionalAuth } from '../middlewares/auth.middleware.js';
import { ROLES, OWNER_ROLES, SALES_ROLES, STAFF_ROLES, PERMISSIONS } from '../constants/roles.js';
import * as ctrl from '../controllers/analytics.controller.js';

const router = Router();

const trackLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 45,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many events' },
});

router.post('/track', trackLimiter, optionalAuth, validate({ body: ctrl.trackBody }), ctrl.track);

router.get(
  '/staff/analytics/admin',
  protect,
  authorize(OWNER_ROLES, PERMISSIONS.REPORTS_VIEW),
  validate({ query: ctrl.rangeQuery }),
  ctrl.adminDashboard,
);
router.get(
  '/staff/analytics/sales',
  protect,
  authorize(SALES_ROLES, 'earnings', 'orders'),
  validate({ query: ctrl.rangeQuery }),
  ctrl.salesDashboard,
);
router.get(
  '/staff/analytics/overview',
  protect,
  authorize(STAFF_ROLES, 'dashboard'),
  validate({ query: ctrl.rangeQuery }),
  ctrl.overview,
);

export default router;
