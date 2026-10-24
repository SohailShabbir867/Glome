import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';
import { EmailLog } from '../../models/EmailLog.model.js';
import { logger } from '../../utils/logger.js';

let transporter;
const smtpConfigured = Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS);

const getTransporter = () => {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT || 465,
      secure: (env.SMTP_PORT || 465) === 465,
      auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
      pool: true,
      maxConnections: 3,
    });
  }
  return transporter;
};

export const isSmtpConfigured = () => smtpConfigured;

/**
 * Sends one email and always records it in the outbox (EmailLog).
 * Never throws: a failed email must not break an order or a signup.
 * Without SMTP settings the email is stored as "simulated" so the whole
 * flow can be developed and demoed without a mail server.
 */
export const sendMail = async ({ to, subject, html, text, type, campaign, user, headers }) => {
  const base = { to, subject, type, campaign, user };

  if (!smtpConfigured) {
    if (env.NODE_ENV === 'production') {
      logger.error(`[email:error] Failed to send email: SMTP is not configured in production mode`);
      throw new Error('SMTP is not configured in production mode');
    }
    await EmailLog.create({ ...base, status: 'simulated' }).catch(() => {});
    logger.info(`[email:simulated] ${type} -> ${to}: ${subject}`);
    return { ok: true, simulated: true };
  }

  try {
    await getTransporter().sendMail({
      from: env.EMAIL_FROM || env.SMTP_USER,
      to,
      subject,
      html,
      text,
      headers,
    });
    await EmailLog.create({ ...base, status: 'sent' }).catch(() => {});
    return { ok: true };
  } catch (err) {
    logger.error(`[email:failed] ${type} -> ${to}: ${err.message}`);
    await EmailLog.create({ ...base, status: 'failed', error: err.message }).catch(() => {});
    return { ok: false, error: err.message };
  }
};
