import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import * as reviews from '../services/review.service.js';
import * as community from '../services/community.service.js';
import * as admin from '../services/admin.service.js';
import * as settings from '../services/settings.service.js';
import { audit } from '../services/audit.service.js';

// ---- Reviews --------------------------------------------------------------------------------
export const productReviews = asyncHandler(async (req, res) => {
  const { items, summary, meta } = await reviews.listReviews(req.params.slug, req.validated.query);
  return sendSuccess(res, { data: { items, summary }, meta });
});

export const createReview = asyncHandler(async (req, res) => {
  const review = await reviews.createReview(req.user, req.params.slug, req.validated.body);
  return sendSuccess(res, { statusCode: 201, message: 'Thanks for your review', data: review });
});

export const moderationList = asyncHandler(async (req, res) => {
  const { items, meta } = await reviews.listForModeration(req.validated.query);
  return sendSuccess(res, { data: items, meta });
});

export const deleteReview = asyncHandler(async (req, res) => {
  await reviews.deleteReview(req.params.id);
  await audit(req, { action: 'review.delete', entity: 'Review', entityId: req.params.id });
  return sendSuccess(res, { message: 'Review removed' });
});

// ---- Contact + newsletter ------------------------------------------------------------------
export const contact = asyncHandler(async (req, res) => {
  await community.createContactMessage(req.validated.body, req.user);
  return sendSuccess(res, { statusCode: 201, message: 'Message sent. We usually reply within a day' });
});

export const customerChatHistory = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await community.getCustomerMessages(req.user._id) }),
);

export const sendCustomerChat = asyncHandler(async (req, res) => {
  const { message, orderId } = req.validated.body;
  const chat = await community.sendCustomerChatMessage(req.user._id, req.user, message, orderId);
  return sendSuccess(res, { statusCode: 201, message: 'Message sent', data: chat });
});

export const subscribe = asyncHandler(async (req, res) => {
  const result = await community.subscribe(req.validated.body.email, req.validated.body.source);
  return sendSuccess(res, { statusCode: 200, message: result.message, data: { status: result.status } });
});

export const confirmNewsletter = asyncHandler(async (req, res) => {
  const sub = await community.confirmSubscription(req.params.token);
  return sendSuccess(res, { message: 'Your newsletter subscription has been confirmed', data: { email: sub.email } });
});

export const unsubscribe = asyncHandler(async (req, res) => {
  await community.unsubscribe(req.params.token);
  return sendSuccess(res, { message: 'You have been unsubscribed from marketing emails' });
});

export const publicSettings = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await settings.getPublicSettings() }),
);

// ---- Staff: messages -----------------------------------------------------------------------------
export const listMessages = asyncHandler(async (req, res) => {
  const { items, meta } = await community.listMessages(req.validated.query);
  return sendSuccess(res, { data: items, meta });
});

export const replyMessage = asyncHandler(async (req, res) => {
  const msg = await community.replyToMessage(req.params.id, req.validated.body.body, req.user);
  return sendSuccess(res, { message: 'Reply sent', data: msg });
});

export const setMessageStatus = asyncHandler(async (req, res) => {
  const msg = await community.setMessageStatus(req.params.id, req.validated.body.status);
  return sendSuccess(res, { message: 'Updated', data: msg });
});

// ---- Exchanges --------------------------------------------------------------------------------------
export const requestExchange = asyncHandler(async (req, res) => {
  const ticket = await community.requestExchange(req.user, req.validated.body);
  return sendSuccess(res, { statusCode: 201, message: 'Request sent', data: ticket });
});

export const myExchanges = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await community.myExchanges(req.user._id) }),
);

export const listExchanges = asyncHandler(async (req, res) => {
  const { items, meta } = await community.listExchanges(req.validated.query);
  return sendSuccess(res, { data: items, meta });
});

export const updateExchange = asyncHandler(async (req, res) => {
  const ticket = await community.updateExchange(req.params.id, req.validated.body, req.user);
  await audit(req, { action: 'exchange.update', entity: 'Exchange', entityId: ticket._id, summary: `${ticket.ticketNumber} -> ${ticket.status}` });
  return sendSuccess(res, { message: `Request ${ticket.status}`, data: ticket });
});

// ---- Owner: customers, staff, logs, settings ----------------------------------------------------
export const listCustomers = asyncHandler(async (req, res) => {
  const { items, meta } = await admin.listCustomers(req.validated.query);
  return sendSuccess(res, { data: items, meta });
});

export const getCustomer = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await admin.getCustomer(req.params.id) }),
);

export const setCustomerStatus = asyncHandler(async (req, res) => {
  const user = await admin.setCustomerStatus(req.params.id, req.validated.body.status);
  await audit(req, { action: 'customer.status', entity: 'User', entityId: user._id, summary: `${user.email} -> ${user.status}` });
  return sendSuccess(res, { message: `Customer ${user.status}`, data: user });
});

export const listStaff = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await admin.listStaff() }),
);

export const createStaff = asyncHandler(async (req, res) => {
  const result = await admin.createStaff(req.validated.body, req.user);
  const user = result.user || result;
  await audit(req, { action: 'staff.create', entity: 'User', entityId: user._id, summary: `${user.email} (${user.role})` });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Staff account created and credentials sent to their email',
    data: { ...user.toJSON(), tempPassword: result.tempPassword },
  });
});

export const updateStaff = asyncHandler(async (req, res) => {
  const user = await admin.updateStaff(req.params.id, req.validated.body, req.user);
  await audit(req, { action: 'staff.update', entity: 'User', entityId: user._id, summary: `${user.email} (${user.role}, ${user.status})` });
  return sendSuccess(res, { message: 'Staff account updated', data: user });
});

export const resetStaffPassword = asyncHandler(async (req, res) => {
  const result = await admin.resetStaffPassword(req.params.id, req.validated.body?.password, req.user);
  await audit(req, { action: 'staff.password', entity: 'User', entityId: req.params.id });
  return sendSuccess(res, {
    message: 'Password reset and temporary credentials sent to staff email',
    data: { tempPassword: result?.tempPassword },
  });
});

export const auditLog = asyncHandler(async (req, res) => {
  const { items, meta } = await admin.listAudit(req.validated.query);
  return sendSuccess(res, { data: items, meta });
});

export const emailLog = asyncHandler(async (req, res) => {
  const { items, meta, totals } = await admin.listEmails(req.validated.query);
  return sendSuccess(res, { data: { items, totals }, meta });
});

export const subscribers = asyncHandler(async (req, res) => {
  const { items, meta, totals } = await admin.listSubscribers(req.validated.query);
  return sendSuccess(res, { data: { items, totals }, meta });
});

export const getSettings = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await settings.getSettings() }),
);

export const updateSettings = asyncHandler(async (req, res) => {
  const doc = await settings.updateSettings(req.validated.body);
  await audit(req, { action: 'settings.update', entity: 'Setting', summary: Object.keys(req.validated.body).join(', ') });
  return sendSuccess(res, { message: 'Settings saved', data: doc });
});
