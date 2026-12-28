import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { validate } from '../middlewares/validate.middleware.js';
import { protect, authorize } from '../middlewares/auth.middleware.js';
import { OWNER_ROLES, PERMISSIONS } from '../constants/roles.js';
import { idParams } from '../validators/common.js';
import * as ctrl from '../controllers/marketing.controller.js';

// Everything in here belongs to the store owner or authorized marketing managers.
const router = Router();
router.use(protect);

const canReadMarketing = authorize(OWNER_ROLES, 'marketing', PERMISSIONS.MARKETING_MANAGE);
const canManageMarketing = authorize(OWNER_ROLES, PERMISSIONS.MARKETING_MANAGE);
const canReadAutomations = authorize(OWNER_ROLES, 'automations', 'marketing', PERMISSIONS.MARKETING_MANAGE);

const automationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 1000 : 5,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many automation runs requested, please wait before retrying' },
});

router.get('/campaigns', canReadMarketing, ctrl.list);
router.get('/campaigns/audience', canReadMarketing, validate({ query: ctrl.audienceQuery }), ctrl.audience);
router.post('/campaigns', canManageMarketing, validate({ body: ctrl.campaignBody }), ctrl.create);
router.get('/campaigns/:id', canReadMarketing, validate({ params: idParams }), ctrl.get);
router.put('/campaigns/:id', canManageMarketing, validate({ params: idParams, body: ctrl.campaignUpdateBody }), ctrl.update);
router.delete('/campaigns/:id', canManageMarketing, validate({ params: idParams }), ctrl.remove);
router.post('/campaigns/:id/duplicate', canManageMarketing, validate({ params: idParams }), ctrl.duplicate);
router.post(
  '/campaigns/:id/test',
  authorize(OWNER_ROLES, PERMISSIONS.MARKETING_SEND),
  validate({ params: idParams, body: ctrl.testBody }),
  ctrl.sendTest,
);
router.post(
  '/campaigns/:id/send',
  authorize(OWNER_ROLES, PERMISSIONS.MARKETING_SEND),
  validate({ params: idParams }),
  ctrl.send,
);

router.get('/automations', canReadAutomations, ctrl.listAutomations);
router.post('/automations/:job/run', automationLimiter, canManageMarketing, ctrl.runAutomation);

export default router;
