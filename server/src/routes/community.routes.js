import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { validate } from '../middlewares/validate.middleware.js';
import { protect, authorize, optionalAuth } from '../middlewares/auth.middleware.js';
import { ROLES, SALES_ROLES, ADMIN_ROLES } from '../constants/roles.js';
import { idParams, slugParams } from '../validators/common.js';
import * as v from '../validators/misc.validator.js';
import * as ctrl from '../controllers/community.controller.js';

const router = Router();
const staff = [protect, authorize(SALES_ROLES, 'customers', 'messages')];
const owner = [protect, authorize(ADMIN_ROLES, 'settings', 'staff')];

// Forms anyone can submit are rate limited so they cannot be used to flood the inbox.
const formLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 1000 : 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many submissions, please try again later' },
});

// ---- Public -------------------------------------------------------------------------------------
router.get('/settings/public', ctrl.publicSettings);
router.get('/products/:slug/reviews', validate({ params: slugParams, query: v.reviewListQuery }), ctrl.productReviews);
router.post('/contact', formLimiter, optionalAuth, validate({ body: v.contactBody }), ctrl.contact);
router.post('/newsletter/subscribe', formLimiter, validate({ body: v.subscribeBody }), ctrl.subscribe);
router.post('/newsletter/unsubscribe/:token', validate({ params: v.unsubscribeParams }), ctrl.unsubscribe);

// ---- Customer -------------------------------------------------------------------------------------
router.post('/products/:slug/reviews', protect, validate({ params: slugParams, body: v.reviewBody }), ctrl.createReview);
router.get('/exchanges/mine', protect, ctrl.myExchanges);
router.post('/exchanges', protect, validate({ body: v.exchangeBody }), ctrl.requestExchange);
router.get('/messages/mine', protect, ctrl.customerChatHistory);
router.post('/messages/chat', protect, validate({ body: v.chatMessageBody }), ctrl.sendCustomerChat);

// ---- Staff -------------------------------------------------------------------------------------------
router.get('/staff/messages', ...staff, validate({ query: v.listQuery }), ctrl.listMessages);
router.post(
  '/staff/messages/:id/reply',
  ...staff,
  validate({ params: idParams, body: v.messageReplyBody }),
  ctrl.replyMessage,
);
router.put(
  '/staff/messages/:id/status',
  ...staff,
  validate({ params: idParams, body: v.messageStatusBody }),
  ctrl.setMessageStatus,
);
router.get('/staff/exchanges', ...staff, validate({ query: v.listQuery }), ctrl.listExchanges);
router.put(
  '/staff/exchanges/:id',
  ...staff,
  validate({ params: idParams, body: v.exchangeUpdateBody }),
  ctrl.updateExchange,
);
router.get('/staff/customers', ...staff, validate({ query: v.customersQuery }), ctrl.listCustomers);
router.get('/staff/customers/:id', ...staff, validate({ params: idParams }), ctrl.getCustomer);

// ---- Owner only -----------------------------------------------------------------------------------------
router.put(
  '/staff/customers/:id/status',
  ...owner,
  validate({ params: idParams, body: v.customerStatusBody }),
  ctrl.setCustomerStatus,
);
router.get('/staff/reviews', ...owner, validate({ query: v.listQuery }), ctrl.moderationList);
router.delete('/staff/reviews/:id', ...owner, validate({ params: idParams }), ctrl.deleteReview);

router.get('/staff/team', ...owner, ctrl.listStaff);
router.post('/staff/team', ...owner, validate({ body: v.staffCreateBody }), ctrl.createStaff);
router.put(
  '/staff/team/:id',
  ...owner,
  validate({ params: idParams, body: v.staffUpdateBody }),
  ctrl.updateStaff,
);
router.post(
  '/staff/team/:id/password',
  ...owner,
  validate({ params: idParams, body: v.staffPasswordBody }),
  ctrl.resetStaffPassword,
);

router.get('/staff/audit-log', ...owner, validate({ query: v.logQuery }), ctrl.auditLog);
router.get('/staff/email-log', ...owner, validate({ query: v.logQuery }), ctrl.emailLog);
router.get('/staff/subscribers', ...owner, validate({ query: v.logQuery }), ctrl.subscribers);

router.get('/staff/settings', ...owner, ctrl.getSettings);
router.put('/staff/settings', ...owner, validate({ body: v.settingsBody }), ctrl.updateSettings);

export default router;
