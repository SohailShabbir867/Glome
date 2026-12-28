import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { validate } from '../middlewares/validate.middleware.js';
import { protect, authorize, optionalAuth } from '../middlewares/auth.middleware.js';
import { OWNER_ROLES, PERMISSIONS } from '../constants/roles.js';
import { idParams, slugParams } from '../validators/common.js';
import * as v from '../validators/misc.validator.js';
import * as ctrl from '../controllers/community.controller.js';

const router = Router();
const messagesStaff = [protect, authorize(OWNER_ROLES, 'messages')];
const exchangesStaff = [protect, authorize(OWNER_ROLES, 'exchanges')];
const customersStaff = [protect, authorize(OWNER_ROLES, 'customers')];
const ownerStaff = [protect, authorize(OWNER_ROLES, PERMISSIONS.STAFF_MANAGE)];
const settingsRead = [protect, authorize(OWNER_ROLES, PERMISSIONS.STORE_SETTINGS, 'settings')];
const ownerSettings = [protect, authorize(OWNER_ROLES, PERMISSIONS.STORE_SETTINGS)];
const ownerLogs = [protect, authorize(OWNER_ROLES, PERMISSIONS.LOGS_VIEW)];
const ownerCustomerStatus = [protect, authorize(OWNER_ROLES, PERMISSIONS.CUSTOMERS_BLOCK)];
const reviewsRead = [protect, authorize(OWNER_ROLES, 'reviews', PERMISSIONS.REVIEWS_DELETE)];
const ownerReviews = [protect, authorize(OWNER_ROLES, PERMISSIONS.REVIEWS_DELETE)];

// Forms anyone can submit are rate limited so they cannot be used to flood the inbox.
const formLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 1000 : 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many submissions, please try again later' },
});

const reviewLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 1000 : 10,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many reviews submitted, please try again later' },
});

const chatLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: process.env.NODE_ENV === 'test' ? 1000 : 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { success: false, message: 'Too many chat messages sent, please slow down' },
});

// ---- Public -------------------------------------------------------------------------------------
router.get('/settings/public', ctrl.publicSettings);
router.get('/products/:slug/reviews', validate({ params: slugParams, query: v.reviewListQuery }), ctrl.productReviews);
router.post('/contact', formLimiter, optionalAuth, validate({ body: v.contactBody }), ctrl.contact);
router.post('/newsletter/subscribe', formLimiter, validate({ body: v.subscribeBody }), ctrl.subscribe);
router.get('/newsletter/confirm/:token', validate({ params: v.confirmNewsletterParams }), ctrl.confirmNewsletter);
router.post('/newsletter/confirm/:token', validate({ params: v.confirmNewsletterParams }), ctrl.confirmNewsletter);
router.post('/newsletter/unsubscribe/:token', validate({ params: v.unsubscribeParams }), ctrl.unsubscribe);

// ---- Customer -------------------------------------------------------------------------------------
router.post('/products/:slug/reviews', reviewLimiter, protect, validate({ params: slugParams, body: v.reviewBody }), ctrl.createReview);
router.get('/exchanges/mine', protect, ctrl.myExchanges);
router.post('/exchanges', protect, validate({ body: v.exchangeBody }), ctrl.requestExchange);
router.get('/messages/mine', protect, ctrl.customerChatHistory);
router.post('/messages/chat', chatLimiter, protect, validate({ body: v.chatMessageBody }), ctrl.sendCustomerChat);

// ---- Staff -------------------------------------------------------------------------------------------
router.get('/staff/messages', ...messagesStaff, validate({ query: v.listQuery }), ctrl.listMessages);
router.post(
  '/staff/messages/:id/reply',
  ...messagesStaff,
  validate({ params: idParams, body: v.messageReplyBody }),
  ctrl.replyMessage,
);
router.put(
  '/staff/messages/:id/status',
  ...messagesStaff,
  validate({ params: idParams, body: v.messageStatusBody }),
  ctrl.setMessageStatus,
);
router.get('/staff/exchanges', ...exchangesStaff, validate({ query: v.listQuery }), ctrl.listExchanges);
router.put(
  '/staff/exchanges/:id',
  ...exchangesStaff,
  validate({ params: idParams, body: v.exchangeUpdateBody }),
  ctrl.updateExchange,
);
router.get('/staff/customers', ...customersStaff, validate({ query: v.customersQuery }), ctrl.listCustomers);
router.get('/staff/customers/:id', ...customersStaff, validate({ params: idParams }), ctrl.getCustomer);

// ---- Owner only -----------------------------------------------------------------------------------------
router.put(
  '/staff/customers/:id/status',
  ...ownerCustomerStatus,
  validate({ params: idParams, body: v.customerStatusBody }),
  ctrl.setCustomerStatus,
);
router.get('/staff/reviews', ...reviewsRead, validate({ query: v.listQuery }), ctrl.moderationList);
router.delete('/staff/reviews/:id', ...ownerReviews, validate({ params: idParams }), ctrl.deleteReview);

router.get('/staff/team', ...ownerStaff, ctrl.listStaff);
router.post('/staff/team', ...ownerStaff, validate({ body: v.staffCreateBody }), ctrl.createStaff);
router.put(
  '/staff/team/:id',
  ...ownerStaff,
  validate({ params: idParams, body: v.staffUpdateBody }),
  ctrl.updateStaff,
);
router.post(
  '/staff/team/:id/password',
  ...ownerStaff,
  validate({ params: idParams, body: v.staffPasswordBody }),
  ctrl.resetStaffPassword,
);

router.get('/staff/audit-log', ...ownerLogs, validate({ query: v.logQuery }), ctrl.auditLog);
router.get('/staff/email-log', ...ownerLogs, validate({ query: v.logQuery }), ctrl.emailLog);
router.get('/staff/subscribers', ...ownerLogs, validate({ query: v.logQuery }), ctrl.subscribers);

router.get('/staff/settings', ...settingsRead, ctrl.getSettings);
router.put('/staff/settings', ...ownerSettings, validate({ body: v.settingsBody }), ctrl.updateSettings);

export default router;
