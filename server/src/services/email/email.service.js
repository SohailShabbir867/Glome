import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { sendMail } from './mailer.js';
import { appLink } from './layout.js';
import * as tpl from './templates.js';
import { availablePaymentMethods, getSettings } from '../settings.service.js';

// ---- Unsubscribe links ------------------------------------------------
// Customers: "u.<userId>.<signature>" (no extra storage needed, cannot be forged).
// Newsletter subscribers: "s.<token>" (token stored on the subscriber).
// Dedicated key derived specifically for unsubscribe tokens so JWT_ACCESS_SECRET is never reused.
const UNSUBSCRIBE_SECRET = crypto
  .createHmac('sha256', env.JWT_ACCESS_SECRET)
  .update('glome-unsubscribe-token-secret-salt-v1')
  .digest('hex');

const sign = (value) =>
  crypto.createHmac('sha256', UNSUBSCRIBE_SECRET).update(`unsub:${value}`).digest('hex').slice(0, 32);

export const userUnsubscribeToken = (userId) => `u.${userId}.${sign(userId.toString())}`;
export const subscriberUnsubscribeToken = (token) => `s.${token}`;

export const parseUnsubscribeToken = (token = '') => {
  const [kind, a, b] = token.split('.');
  if (kind === 'u' && a && b) {
    const expected = sign(a);
    const ok =
      expected.length === b.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(b));
    return ok ? { kind: 'user', id: a } : null;
  }
  if (kind === 's' && a) return { kind: 'subscriber', token: a };
  return null;
};

export const unsubscribeUrl = (token) => appLink(`/unsubscribe/${token}`);

const firstName = (user) => (user.name || 'there').split(' ')[0];

// ---- Transactional emails (always sent) --------------------------------
export const sendWelcomeEmail = async (user, couponCode) => {
  const settings = await getSettings();
  if (!settings.automation.welcomeEmail) return;
  const mail = tpl.welcomeEmail({ name: user.name, couponCode });
  await sendMail({ to: user.email, ...mail, type: 'welcome', user: user._id });
};

export const sendVerificationEmail = async (user, verifyUrl) => {
  const mail = tpl.verificationEmail({ name: user.name, verifyUrl });
  await sendMail({ to: user.email, ...mail, type: 'email_verification', user: user._id });
};

export const sendOrderConfirmation = async (order, user, checkoutSettings) => {
  // Never email disabled transfer details or issue payment requests for sample orders.
  const settings = checkoutSettings || await getSettings();
  if (order.isDemo || !settings.automation.orderEmails) return;
  const bank = order.payment.method === 'bank_transfer' && availablePaymentMethods(settings).includes('bank_transfer');
  const mail = tpl.orderConfirmationEmail({
    order,
    name: user.name,
    bankDetails: bank ? settings.bankDetails : null,
    currency: settings.store.currency,
  });
  await sendMail({ to: user.email, ...mail, type: 'order_confirmation', user: user._id });
};

export const sendOrderStatusEmail = async (order, user) => {
  const settings = await getSettings();
  if (!settings.automation.orderEmails) return;
  const mail = tpl.orderStatusEmail({ order, name: user.name });
  await sendMail({ to: user.email, ...mail, type: `order_${order.status}`, user: user._id });
};

export const sendPasswordResetEmail = async (user, resetUrl) => {
  const mail = tpl.passwordResetEmail({ name: user.name, resetUrl });
  return sendMail({ to: user.email, ...mail, type: 'password_reset', user: user._id });
};

export const sendStaffInviteEmail = async (user, { tempPassword, roleName, roleDescription, loginUrl }) => {
  const mail = tpl.staffInviteEmail({
    name: user.name,
    email: user.email,
    tempPassword,
    roleName,
    roleDescription,
    loginUrl,
  });
  return sendMail({ to: user.email, ...mail, type: 'staff_invite', user: user._id });
};

export const sendContactReply = async ({ to, name, reply, original }) => {
  const mail = tpl.contactReplyEmail({ name, reply, original });
  await sendMail({ to, ...mail, type: 'contact_reply' });
};

// ---- Automated lifecycle emails ---------------------------------------
export const sendAbandonedCartEmail = async (user, items, couponCode) => {
  const settings = await getSettings();
  const mail = tpl.abandonedCartEmail({
    name: user.name,
    items,
    couponCode,
    currency: settings.store.currency,
  });
  await sendMail({ to: user.email, ...mail, type: 'abandoned_cart', user: user._id });
};

export const sendReviewRequest = async (order, user) => {
  const mail = tpl.reviewRequestEmail({ name: user.name, order });
  await sendMail({ to: user.email, ...mail, type: 'review_request', user: user._id });
};

export const sendWinBackEmail = async (user, couponCode) => {
  const mail = tpl.winBackEmail({
    name: user.name,
    couponCode,
    unsubscribeUrl: unsubscribeUrl(userUnsubscribeToken(user._id)),
  });
  await sendMail({
    to: user.email,
    ...mail,
    type: 'win_back',
    user: user._id,
    headers: { 'List-Unsubscribe': `<${unsubscribeUrl(userUnsubscribeToken(user._id))}>` },
  });
};

export const sendLowStockAlert = async (adminEmails, products) => {
  const mail = tpl.lowStockEmail({ products });
  await Promise.all(adminEmails.map((to) => sendMail({ to, ...mail, type: 'low_stock' })));
};

export const sendWeeklyDigest = async (adminEmails, data) => {
  const settings = await getSettings();
  const mail = tpl.weeklyDigestEmail({ ...data, currency: settings.store.currency });
  await Promise.all(adminEmails.map((to) => sendMail({ to, ...mail, type: 'weekly_digest' })));
};

// ---- Marketing ----------------------------------------------------------
export const sendCampaignEmail = async ({ campaign, to, token, userId }) => {
  const url = unsubscribeUrl(token);
  const mail = tpl.campaignEmail({ campaign, unsubscribeUrl: url });
  return sendMail({
    to,
    ...mail,
    type: 'campaign',
    campaign: campaign._id,
    user: userId,
    headers: { 'List-Unsubscribe': `<${url}>` },
  });
};

export const sendNewsletterConfirmation = async (email, confirmToken) => {
  const confirmUrl = appLink(`/newsletter/confirm/${confirmToken}`);
  const mail = tpl.newsletterConfirmationEmail({ confirmUrl });
  await sendMail({ to: email, ...mail, type: 'newsletter_confirmation' });
};

export { firstName };
