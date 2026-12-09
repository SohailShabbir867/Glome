import nodemailer from 'nodemailer';
import { env } from '../../config/env.js';
import { EmailLog } from '../../models/EmailLog.model.js';
import { logger } from '../../utils/logger.js';

let transporter;

const parseMailbox = (raw = '') => {
  const trimmed = String(raw).trim();
  const match = trimmed.match(/^(?:"([^"]*)"|'([^']*)'|([^<]+?))\s*<([^>]+)>$/);
  if (match) {
    const name = (match[1] ?? match[2] ?? match[3] ?? '').trim();
    const address = match[4].trim();
    return { name, address };
  }
  return { name: '', address: trimmed };
};

const getCredentials = () => {
  const host = (env.SMTP_HOST || '').trim();
  const user = (env.SMTP_USER || '').trim();
  // Strip spaces from Google 16-character App Passwords (e.g. "abcd efgh ijkl mnop" -> "abcdefghijklmnop")
  const pass = (env.SMTP_PASS || '').replace(/\s+/g, '');
  const isGmail = host.toLowerCase().includes('gmail') || user.toLowerCase().endsWith('@gmail.com');
  const port = Number(env.SMTP_PORT) || (isGmail ? 587 : 465);
  const configured = Boolean(user && pass && (host || isGmail));
  return { host, port, user, pass, isGmail, configured };
};

export const isSmtpConfigured = () => getCredentials().configured;

const getTransporter = () => {
  if (!transporter) {
    const { host, port, user, pass, isGmail } = getCredentials();

    if (host) {
      transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        requireTLS: port === 587,
        auth: { user, pass },
      });
    } else if (isGmail) {
      transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user, pass },
      });
    } else {
      transporter = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port,
        secure: port === 465,
        requireTLS: port === 587,
        auth: { user, pass },
      });
    }
  }
  return transporter;
};

export const getFromAddress = () => {
  const { user, isGmail } = getCredentials();
  const parsed = parseMailbox(env.EMAIL_FROM || '');
  if (isGmail && user) {
    // Google requires the envelope/sender address to match the authenticated Gmail account
    const displayName = parsed.name || 'Glome';
    return `"${displayName}" <${user}>`;
  }
  return env.EMAIL_FROM || user;
};

export const getReplyToAddress = () => {
  const { user } = getCredentials();
  const parsed = parseMailbox(env.EMAIL_FROM || '');
  if (!parsed.address || !parsed.address.includes('@')) return undefined;
  if (user && parsed.address.toLowerCase() === user.toLowerCase()) return undefined;
  return parsed.name ? `"${parsed.name}" <${parsed.address}>` : parsed.address;
};

export const verifyConnection = async () => {
  const { configured, isGmail, host } = getCredentials();
  if (!configured) {
    logger.info('[email] SMTP is not configured. Running in simulated mode.');
    return { ok: false, error: 'SMTP not configured' };
  }
  try {
    await getTransporter().verify();
    logger.info(`[email] Connected to SMTP server successfully (${isGmail ? 'Gmail' : host})`);
    return { ok: true };
  } catch (err) {
    logger.error(`[email] SMTP connection failed: ${err.message}`);
    return { ok: false, error: err.message };
  }
};

/**
 * Sends one email and always records it in the outbox (EmailLog).
 * Never throws: a failed email must not break an order or a signup.
 * Without SMTP settings the email is stored as "simulated" so the whole
 * flow can be developed and demoed without a mail server.
 */
export const sendMail = async ({ to, subject, html, text, type, campaign, user, headers, replyTo }) => {
  const base = { to, subject, type, campaign, user };

  if (!isSmtpConfigured()) {
    await EmailLog.create({ ...base, status: 'simulated' }).catch(() => {});
    logger.info(`[email:simulated] ${type} -> ${to}: ${subject}`);
    return { ok: true, simulated: true };
  }

  try {
    const resolvedReplyTo = replyTo ?? getReplyToAddress();
    await getTransporter().sendMail({
      from: getFromAddress(),
      ...(resolvedReplyTo ? { replyTo: resolvedReplyTo } : {}),
      to,
      subject,
      html,
      text,
      headers,
    });
    await EmailLog.create({ ...base, status: 'sent' }).catch(() => {});
    logger.info(`[email:sent] ${type} -> ${to}: ${subject}`);
    return { ok: true };
  } catch (err) {
    logger.error(`[email:failed] ${type} -> ${to}: ${err.message}`);
    await EmailLog.create({ ...base, status: 'failed', error: err.message }).catch(() => {});
    return { ok: false, error: err.message };
  }
};
