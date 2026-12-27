import { env } from '../../config/env.js';

// Glome brand colours, inlined because email clients ignore most external CSS.
export const COLORS = {
  forest: '#012D1D',
  cream: '#F7F4EF',
  caramel: '#8E4E14',
  line: '#E8E2D9',
  muted: '#596b63',
  white: '#ffffff',
  successBg: '#ecfdf5',
  successBorder: '#a7f3d0',
  successText: '#065f46',
  warningBg: '#fffbeb',
  warningBorder: '#fde68a',
  warningText: '#92400e',
  dangerBg: '#fef2f2',
  dangerBorder: '#fecaca',
  dangerText: '#991b1b',
  infoBg: '#eff6ff',
  infoBorder: '#bfdbfe',
  infoText: '#1e40af',
};

const C = COLORS;

export const escapeHtml = (value = '') =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const firstNameOf = (name) => {
  const cleaned = String(name || '').trim();
  return cleaned ? cleaned.split(/\s+/)[0] : 'there';
};

export const money = (n, currency = 'USD') =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(n || 0);

export const appLink = (path = '/') => `${env.APP_URL.replace(/\/$/, '')}${path}`;

export const badge = (label, tone = 'caramel') => {
  const styles = {
    caramel: { bg: C.cream, border: '#e5d4c0', color: C.caramel },
    success: { bg: C.successBg, border: C.successBorder, color: C.successText },
    warning: { bg: C.warningBg, border: C.warningBorder, color: C.warningText },
    danger: { bg: C.dangerBg, border: C.dangerBorder, color: C.dangerText },
    info: { bg: C.infoBg, border: C.infoBorder, color: C.infoText },
  }[tone] || { bg: C.cream, border: C.line, color: C.forest };

  return `<p style="margin:0 0 12px;"><span style="display:inline-block;padding:4px 12px;border-radius:999px;background:${styles.bg};border:1px solid ${styles.border};color:${styles.color};font-size:12px;font-weight:700;letter-spacing:0.3px;text-transform:uppercase;">${escapeHtml(label)}</span></p>`;
};

export const button = (label, href) =>
  `<table role="presentation" class="email-btn-wrap" cellspacing="0" cellpadding="0" border="0" style="margin:22px 0 20px;">
    <tr>
      <td align="center" style="border-radius:999px;background:${C.caramel};">
        <a href="${escapeHtml(href)}" class="email-btn" style="display:inline-block;background:${C.caramel};color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;line-height:1.2;padding:14px 28px;border-radius:999px;mso-padding-alt:14px 28px;">${escapeHtml(label)}</a>
      </td>
    </tr>
  </table>`;

export const paragraph = (html, tone = 'default') => {
  const isMuted = tone === 'muted';
  const style = isMuted
    ? `margin:0 0 14px;font-size:13px;line-height:1.6;color:${C.muted};overflow-wrap:anywhere;word-break:break-word;`
    : `margin:0 0 16px;font-size:15px;line-height:1.65;color:${C.forest};overflow-wrap:anywhere;word-break:break-word;`;
  return `<p style="${style}">${html}</p>`;
};

export const heading = (text) =>
  `<h1 class="email-h1" style="margin:0 0 16px;font-family:Georgia,'Times New Roman',serif;font-size:26px;line-height:1.25;color:${C.forest};overflow-wrap:anywhere;word-break:break-word;">${escapeHtml(text)}</h1>`;

export const infoBox = (html, tone = 'cream') => {
  const styles = {
    cream: `background:${C.cream};border:1px solid ${C.line};color:${C.forest};`,
    accent: `background:${C.cream};border:1px solid ${C.line};border-left:4px solid ${C.caramel};color:${C.forest};`,
    warning: `background:${C.warningBg};border:1px solid ${C.warningBorder};color:${C.warningText};`,
    danger: `background:${C.dangerBg};border:1px solid ${C.dangerBorder};color:${C.dangerText};`,
    coupon: `background:${C.cream};border:1px dashed ${C.caramel};color:${C.forest};text-align:center;`,
  }[tone] || `background:${C.cream};border:1px solid ${C.line};color:${C.forest};`;

  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:0 0 18px;">
    <tr>
      <td class="email-card" style="padding:14px 18px;border-radius:12px;font-size:14px;line-height:1.6;overflow-wrap:anywhere;word-break:break-word;${styles}">${html}</td>
    </tr>
  </table>`;
};

export const fallbackLink = (url, label = 'If the button does not work, copy and open this link:') =>
  paragraph(
    `${escapeHtml(label)}<br><a href="${escapeHtml(url)}" style="color:${C.forest};text-decoration:underline;word-break:break-all;overflow-wrap:anywhere;">${escapeHtml(url)}</a>`,
    'muted',
  );

/**
 * Wraps content in the mobile-responsive Glome email shell.
 * `unsubscribeUrl` is only passed for marketing mail (it adds the legal footer link).
 */
export const layout = ({ preheader = '', content, unsubscribeUrl }) => `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <meta name="x-apple-disable-message-reformatting">
  <meta name="format-detection" content="telephone=no,address=no,email=no,date=no,url=no">
  <title>Glome</title>
  <style type="text/css">
    html, body {
      margin: 0 !important;
      padding: 0 !important;
      width: 100% !important;
      height: 100% !important;
      -webkit-text-size-adjust: 100% !important;
      -ms-text-size-adjust: 100% !important;
      background-color: ${C.cream};
    }
    table, td {
      border-collapse: collapse !important;
      mso-table-lspace: 0pt !important;
      mso-table-rspace: 0pt !important;
    }
    img {
      border: 0;
      height: auto;
      line-height: 100%;
      outline: none;
      text-decoration: none;
      max-width: 100%;
    }
    a[x-apple-data-detectors] {
      color: inherit !important;
      text-decoration: none !important;
      font-size: inherit !important;
      font-family: inherit !important;
      font-weight: inherit !important;
      line-height: inherit !important;
    }
    @media only screen and (max-width: 600px) {
      .email-outer {
        padding: 12px 8px !important;
      }
      .email-shell {
        width: 100% !important;
        max-width: 100% !important;
        border-radius: 14px !important;
      }
      .email-header {
        padding: 18px 20px !important;
      }
      .email-body {
        padding: 24px 20px !important;
      }
      .email-footer {
        padding: 18px 20px !important;
      }
      .email-h1 {
        font-size: 22px !important;
        line-height: 1.3 !important;
      }
      .email-btn-wrap {
        width: 100% !important;
      }
      .email-btn {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        text-align: center !important;
        padding: 14px 20px !important;
      }
      .email-card {
        padding: 14px 14px !important;
      }
      .stack-col {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        margin-bottom: 10px !important;
      }
      .stack-spacer {
        display: none !important;
        width: 0 !important;
        height: 0 !important;
        line-height: 0 !important;
        font-size: 0 !important;
      }
      .kv-label {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        padding: 12px 14px 4px !important;
        border-bottom: none !important;
      }
      .kv-value {
        display: block !important;
        width: 100% !important;
        box-sizing: border-box !important;
        padding: 0 14px 12px !important;
      }
    }
  </style>
</head>
<body style="margin:0;padding:0;width:100%;background-color:${C.cream};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%;">
  <div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;font-size:1px;line-height:1px;mso-hide:all;">
    ${escapeHtml(preheader)}${'&nbsp;&zwnj;'.repeat(24)}
  </div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color:${C.cream};">
    <tr>
      <td align="center" class="email-outer" style="padding:28px 12px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" class="email-shell" style="width:100%;max-width:600px;background-color:${C.white};border:1px solid ${C.line};border-radius:20px;overflow:hidden;font-family:'Helvetica Neue',Helvetica,Arial,sans-serif;">
          <tr>
            <td class="email-header" style="background-color:${C.forest};padding:22px 32px;">
              <a href="${escapeHtml(appLink('/'))}" style="font-family:Georgia,'Times New Roman',serif;font-size:26px;font-weight:700;letter-spacing:0.5px;color:#ffffff;text-decoration:none;display:inline-block;">Glome</a>
            </td>
          </tr>
          <tr>
            <td class="email-body" style="padding:32px;background-color:${C.white};">
              ${content}
            </td>
          </tr>
          <tr>
            <td class="email-footer" style="padding:20px 32px;border-top:1px solid ${C.line};background-color:${C.white};font-size:12px;line-height:1.6;color:${C.muted};">
              You are receiving this email from Glome.
              ${unsubscribeUrl ? `<br><a href="${escapeHtml(unsubscribeUrl)}" style="color:${C.muted};text-decoration:underline;display:inline-block;padding-top:4px;">Unsubscribe from marketing emails</a>` : ''}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
