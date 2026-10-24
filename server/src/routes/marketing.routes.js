import { Router } from 'express';
import { validate } from '../middlewares/validate.middleware.js';
import { protect, authorize } from '../middlewares/auth.middleware.js';
import { ROLES, ADMIN_ROLES } from '../constants/roles.js';
import { idParams } from '../validators/common.js';
import * as ctrl from '../controllers/marketing.controller.js';

// Everything in here belongs to the store owner or marketing/discount managers.
const router = Router();
router.use(protect, authorize(ADMIN_ROLES, 'automations', 'discounts'));

router.get('/campaigns', ctrl.list);
router.get('/campaigns/audience', validate({ query: ctrl.audienceQuery }), ctrl.audience);
router.post('/campaigns', validate({ body: ctrl.campaignBody }), ctrl.create);
router.get('/campaigns/:id', validate({ params: idParams }), ctrl.get);
router.put('/campaigns/:id', validate({ params: idParams, body: ctrl.campaignUpdateBody }), ctrl.update);
router.delete('/campaigns/:id', validate({ params: idParams }), ctrl.remove);
router.post('/campaigns/:id/duplicate', validate({ params: idParams }), ctrl.duplicate);
router.post('/campaigns/:id/test', validate({ params: idParams, body: ctrl.testBody }), ctrl.sendTest);
router.post('/campaigns/:id/send', validate({ params: idParams }), ctrl.send);

router.get('/automations', ctrl.listAutomations);
router.post('/automations/:job/run', ctrl.runAutomation);

export default router;
