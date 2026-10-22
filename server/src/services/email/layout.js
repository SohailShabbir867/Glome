import { env } from '../../config/env.js';

// Glome brand colours, inlined because email clients ignore most CSS.
const C = {
  forest: '#012D1D',
  cream: '#F7F4EF',
  caramel: '#8E4E14',
  line: '#E8E2D9',
  muted: '#596b63',
};

export const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export const money = (n, currency = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(n || 0);

export const appLink = (path = '/') => `${env.APP_URL.replace(/\/$/, '')}${path}`;

export const button = (label, href) =>
  `<a href="${escapeHtml(href)}" style="display:inline-block;background:${C.caramel};color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:14px 28px;border-radius:999px;">${escapeHtml(label)}</a>`;

export const paragraph = (html) =>
  `<p style="margin:0 0 16px;font-size:15px;line-height:1.65;color:${C.forest};">${html}</p>`;

export const heading = (text) =>
  `<h1 style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:26px;line-height:1.25;color:${C.forest};">${escapeHtml(text)}</h1>`;

/**
 * Wraps content in the Glome email shell.
 * `unsubscribeUrl` is only passed for marketing mail (it adds the legal footer link).
 */
export const layout = ({ preheader = '', content, unsubscribeUrl }) => `<!doctype html>
<html lang="en">
<body style="margin:0;padding:0;background:${C.cream};">
<span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</span>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${C.cream};padding:32px 12px;">
  <tr><td align="center">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:#ffffff;border:1px solid ${C.line};border-radius:20px;overflow:hidden;font-family:'Helvetica Neue',Arial,sans-serif;">
      <tr><td style="background:${C.forest};padding:22px 32px;">
        <a href="${appLink('/')}" style="font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:700;letter-spacing:0.5px;color:#ffffff;text-decoration:none;">Glome</a>
      </td></tr>
      <tr><td style="padding:32px;">${content}</td></tr>
      <tr><td style="padding:20px 32px;border-top:1px solid ${C.line};font-size:12px;line-height:1.6;color:${C.muted};">
        You are receiving this email from Glome.
        ${unsubscribeUrl ? `<br><a href="${escapeHtml(unsubscribeUrl)}" style="color:${C.muted};">Unsubscribe from marketing emails</a>` : ''}
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>`;
