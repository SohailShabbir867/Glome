import {
  COLORS,
  appLink,
  badge,
  button,
  escapeHtml,
  fallbackLink,
  firstNameOf,
  heading,
  infoBox,
  layout,
  money,
  paragraph,
} from './layout.js';

const C = COLORS;

const itemRows = (items = [], currency = 'USD') =>
  items
    .map(
      (i) => `<tr>
        <td style="padding:12px 12px 12px 0;border-bottom:1px solid ${C.line};font-size:14px;line-height:1.45;color:${C.forest};vertical-align:top;overflow-wrap:anywhere;word-break:break-word;">
          <strong>${escapeHtml(i.name)}</strong><br>
          <span style="color:${C.muted};font-size:13px;">${[i.size, i.color].filter(Boolean).map(escapeHtml).join(' · ')}${[i.size, i.color].some(Boolean) ? ' · ' : ''}Qty ${Number(i.quantity) || 1}</span>
        </td>
        <td align="right" style="padding:12px 0;border-bottom:1px solid ${C.line};font-size:14px;font-weight:600;color:${C.forest};vertical-align:top;white-space:nowrap;">${money((i.price || 0) * (i.quantity || 1), currency)}</td>
      </tr>`,
    )
    .join('');

const itemTable = (items = [], currency = 'USD') =>
  `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;margin:8px 0 20px;">${itemRows(items, currency)}</table>`;

const totalsTable = (order, currency = 'USD') => {
  const row = (label, value, bold = false) =>
    `<tr>
      <td style="padding:${bold ? '10px 12px 4px 0' : '4px 12px 4px 0'};${bold ? `border-top:1px solid ${C.line};` : ''}font-size:${bold ? '15px' : '14px'};color:${bold ? C.forest : C.muted};${bold ? 'font-weight:700;' : ''}">${label}</td>
      <td align="right" style="padding:${bold ? '10px 0 4px' : '4px 0'};${bold ? `border-top:1px solid ${C.line};` : ''}font-size:${bold ? '15px' : '14px'};color:${C.forest};${bold ? 'font-weight:700;' : ''}white-space:nowrap;">${value}</td>
    </tr>`;
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;margin-bottom:22px;">
    ${row('Subtotal', money(order.subtotal, currency))}
    ${order.discount ? row(`Discount${order.couponCode ? ` (${escapeHtml(order.couponCode)})` : ''}`, `-${money(order.discount, currency)}`) : ''}
    ${row('Shipping', order.shippingFee ? money(order.shippingFee, currency) : 'Free')}
    ${order.tax ? row('Tax', money(order.tax, currency)) : ''}
    ${row('Total', money(order.total, currency), true)}
  </table>`;
};

const couponCallout = (code, description) =>
  infoBox(
    `${description ? `${description}<br>` : ''}Use code <strong style="letter-spacing:1px;font-size:16px;color:${C.caramel};">${escapeHtml(code)}</strong> at checkout`,
    'coupon',
  );

export const welcomeEmail = ({ name, couponCode }) => ({
  subject: 'Welcome to Glome',
  html: layout({
    preheader: 'Your account is ready. Here is a little something for your first order.',
    content: [
      badge('Welcome to Glome', 'caramel'),
      heading(`Welcome, ${firstNameOf(name)}`),
      paragraph(
        'Your Glome account is ready. Save your favourites, track every order and check out in a few taps.',
      ),
      couponCode ? couponCallout(couponCode, 'Enjoy 10% off your first order.') : '',
      button('Start shopping', appLink('/shop')),
    ].join(''),
  }),
});

export const verificationEmail = ({ name, verifyUrl }) => ({
  subject: 'Verify your email address',
  html: layout({
    preheader: 'Please confirm your email address to complete your Glome account.',
    content: [
      badge('Action Required', 'info'),
      heading(`Verify your email, ${firstNameOf(name)}`),
      paragraph(
        'Please confirm your email address so we can keep your account secure and send you order updates.',
      ),
      button('Verify Email Address', verifyUrl),
      fallbackLink(verifyUrl, 'Or open this verification link in your browser:'),
    ].join(''),
  }),
});

// Always HTML-escape account fields. A card order can still be awaiting a signed payment event.
const orderPaymentText = (order, bank) => {
  if (order.isDemo) return 'Demo order. No payment is due.';
  if (order.payment.method === 'cod') return 'Cash on delivery';
  if (order.payment.method === 'card') return 'Card via Stripe. Check your order page for payment status.';
  if (order.payment.method !== 'bank_transfer' || !bank?.enabled) return 'Contact the shop for payment instructions.';
  return [
    'Bank transfer',
    bank.bankName,
    bank.accountTitle,
    bank.accountNumber && 'Account number ' + bank.accountNumber,
    bank.iban && 'IBAN ' + bank.iban,
    bank.instructions,
  ]
    .filter(Boolean)
    .map(escapeHtml)
    .join('<br>');
};

export const orderConfirmationEmail = ({ order, name, currency, bankDetails }) => ({
  subject: 'Order ' + order.orderNumber + ' received',
  html: layout({
    preheader: `We received your order ${order.orderNumber}.`,
    content: [
      badge('Order Confirmed', 'success'),
      heading('Thanks for your order'),
      paragraph(
        `Hi ${escapeHtml(firstNameOf(name))}, we received order <strong>${escapeHtml(order.orderNumber)}</strong>. We will email you again when it ships.`,
      ),
      itemTable(order.items, currency),
      totalsTable(order, currency),
      infoBox(
        `<strong>Delivering to</strong><br>${escapeHtml(order.shippingAddress?.fullName || '')}<br>${escapeHtml(order.shippingAddress?.line1 || '')}${order.shippingAddress?.city ? `, ${escapeHtml(order.shippingAddress.city)}` : ''}`,
      ),
      infoBox(`<strong>Payment</strong><br>${orderPaymentText(order, bankDetails)}`),
      button('View your order', appLink(`/account/orders/${order._id}`)),
    ].join(''),
  }),
});

const STATUS_COPY = {
  confirmed: ['Your order is confirmed', 'We confirmed your order and will start packing it shortly.', 'info'],
  processing: ['We are packing your order', 'Your items are being picked and packed.', 'info'],
  shipped: ['Your order is on its way', 'Your order has left our warehouse with the courier.', 'caramel'],
  out_for_delivery: ['Out for delivery', 'The courier is on the way to you. Keep your phone nearby.', 'warning'],
  delivered: ['Delivered', 'Your order has been delivered. We hope you love it.', 'success'],
  cancelled: ['Your order was cancelled', 'Your order was cancelled. Any payment will be refunded.', 'danger'],
  returned: ['Your return was received', 'We received your return and updated your order.', 'info'],
};

export const orderStatusEmail = ({ order, name }) => {
  const [title, text, tone] = STATUS_COPY[order.status] || ['Order update', 'Your order status changed.', 'info'];
  return {
    subject: `${title} · ${order.orderNumber}`,
    html: layout({
      preheader: text,
      content: [
        badge(`Order ${order.orderNumber}`, tone),
        heading(title),
        paragraph(`Hi ${escapeHtml(firstNameOf(name))}, ${text}`),
        order.tracking?.trackingNumber
          ? infoBox(
              `<strong>Tracking</strong><br>${escapeHtml(order.tracking.courier || 'Courier')}: <strong>${escapeHtml(order.tracking.trackingNumber)}</strong>`,
              'accent',
            )
          : '',
        order.status === 'cancelled' && order.cancelReason
          ? infoBox(`<strong>Cancellation Reason</strong><br>${escapeHtml(order.cancelReason)}`, 'danger')
          : '',
        button('Track your order', appLink(`/account/orders/${order._id}`)),
      ].join(''),
    }),
  };
};

export const passwordResetEmail = ({ name, resetUrl }) => ({
  subject: 'Reset your Glome password',
  html: layout({
    preheader: 'This link expires in 30 minutes.',
    content: [
      badge('Security Alert', 'warning'),
      heading('Reset your password'),
      paragraph(
        `Hi ${escapeHtml(firstNameOf(name))}, we got a request to reset your password. This link works for 30 minutes.`,
      ),
      button('Choose a new password', resetUrl),
      fallbackLink(resetUrl, 'Or copy and open this reset link:'),
      paragraph(
        'If you did not ask for this, you can safely ignore this email. Your password will not change.',
        'muted',
      ),
    ].join(''),
  }),
});

export const abandonedCartEmail = ({ name, items, currency, couponCode }) => ({
  subject: 'You left something in your bag',
  html: layout({
    preheader: 'Your picks are still waiting for you.',
    content: [
      badge('Saved in Your Bag', 'caramel'),
      heading('Still thinking it over?'),
      paragraph(
        `Hi ${escapeHtml(firstNameOf(name))}, the items below are still in your bag. Stock moves quickly, so grab them while your size is available.`,
      ),
      itemTable(items, currency),
      couponCode ? couponCallout(couponCode, 'Complete your order today with a special code.') : '',
      button('Return to your bag', appLink('/cart')),
    ].join(''),
  }),
});

export const reviewRequestEmail = ({ name, order }) => ({
  subject: 'How are your new pieces?',
  html: layout({
    preheader: 'Tell other shoppers what you think.',
    content: [
      badge('Share Your Feedback', 'caramel'),
      heading('How did we do?'),
      paragraph(
        `Hi ${escapeHtml(firstNameOf(name))}, your order <strong>${escapeHtml(order.orderNumber)}</strong> arrived a few days ago. A short review helps other shoppers choose with confidence.`,
      ),
      `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;margin:8px 0 18px;">
        ${(order.items || [])
          .slice(0, 3)
          .map(
            (i) => `<tr>
              <td style="padding:0 0 10px;">
                <a href="${escapeHtml(appLink(`/product/${i.slug}#reviews`))}" style="display:block;padding:13px 16px;background:${C.cream};border:1px solid ${C.line};border-radius:12px;color:${C.caramel};font-size:14px;font-weight:700;text-decoration:none;overflow-wrap:anywhere;word-break:break-word;">Review ${escapeHtml(i.name)} &rarr;</a>
              </td>
            </tr>`,
          )
          .join('')}
      </table>`,
    ].join(''),
  }),
});

export const winBackEmail = ({ name, couponCode, unsubscribeUrl }) => ({
  subject: 'We saved something for you',
  html: layout({
    preheader: 'A thank-you for being part of Glome.',
    unsubscribeUrl,
    content: [
      badge('We Miss You', 'caramel'),
      heading('It has been a while'),
      paragraph(
        `Hi ${escapeHtml(firstNameOf(name))}, new arrivals just landed and we would love to see you back.`,
      ),
      couponCode ? couponCallout(couponCode, 'Enjoy 15% off your next order for the next 14 days.') : '',
      button('See what is new', appLink('/shop?sort=newest')),
    ].join(''),
  }),
});

export const lowStockEmail = ({ products = [] }) => {
  const outCount = products.filter((p) => Number(p.totalStock) <= 0).length;
  return {
    subject: `Low stock alert: ${products.length} product${products.length === 1 ? '' : 's'}`,
    html: layout({
      preheader: `${products.length} product${products.length === 1 ? '' : 's'} need restocking${outCount ? ` (${outCount} sold out)` : ''}.`,
      content: [
        badge('Low Stock Alert', outCount > 0 ? 'danger' : 'warning'),
        heading('Products to restock'),
        paragraph('These products are at or below their low stock threshold and need inventory attention.'),
        `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;margin:8px 0 20px;border:1px solid ${C.line};border-radius:12px;overflow:hidden;">
          ${products
            .map((p, idx) => {
              const qty = Number(p.totalStock) || 0;
              const isOut = qty <= 0;
              const pillBg = isOut ? C.dangerBg : C.warningBg;
              const pillColor = isOut ? C.dangerText : C.warningText;
              const border = idx < products.length - 1 ? `border-bottom:1px solid ${C.line};` : '';
              return `<tr>
                <td style="padding:12px 12px 12px 14px;${border}font-size:14px;line-height:1.45;color:${C.forest};font-weight:600;vertical-align:middle;overflow-wrap:anywhere;word-break:break-word;">${escapeHtml(p.name)}</td>
                <td align="right" style="padding:12px 14px 12px 8px;${border}vertical-align:middle;white-space:nowrap;">
                  <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${pillBg};color:${pillColor};font-size:12px;font-weight:700;white-space:nowrap;">${isOut ? 'Sold out' : `${qty} left`}</span>
                </td>
              </tr>`;
            })
            .join('')}
        </table>`,
        button('Open inventory', appLink('/admin/inventory')),
      ].join(''),
    }),
  };
};

export const weeklyDigestEmail = ({ stats, topProducts = [], currency }) => {
  const kpis = [
    ['Revenue', money(stats.revenue, currency)],
    ['Orders', stats.orders],
    ['New customers', stats.newCustomers],
  ];

  return {
    subject: 'Your Glome week in numbers',
    html: layout({
      preheader: `${money(stats.revenue, currency)} in revenue from ${stats.orders} orders.`,
      content: [
        badge('Weekly Store Digest', 'info'),
        heading('Your week in numbers'),
        `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;margin:0 0 22px;">
          <tr>
            ${kpis
              .map(
                ([label, value], idx) =>
                  `<td class="stack-col" width="32%" style="padding:14px 16px;background:${C.cream};border:1px solid ${C.line};border-radius:12px;vertical-align:top;">
                    <div style="font-size:12px;line-height:1.3;color:${C.muted};margin-bottom:4px;">${label}</div>
                    <div style="font-size:21px;line-height:1.2;font-weight:700;color:${C.forest};font-family:Georgia,'Times New Roman',serif;white-space:nowrap;">${escapeHtml(value)}</div>
                  </td>${idx < kpis.length - 1 ? '<td class="stack-spacer" width="10" style="width:10px;font-size:0;line-height:0;">&nbsp;</td>' : ''}`,
              )
              .join('')}
          </tr>
        </table>`,
        topProducts.length
          ? `${paragraph('<strong>Best sellers this week</strong>')}<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;margin:0 0 18px;">
              ${topProducts
                .map(
                  (p) => `<tr>
                    <td style="padding:9px 12px 9px 0;border-bottom:1px solid ${C.line};font-size:14px;color:${C.forest};overflow-wrap:anywhere;word-break:break-word;">${escapeHtml(p.name)}</td>
                    <td align="right" style="padding:9px 0;border-bottom:1px solid ${C.line};font-size:13px;font-weight:600;color:${C.muted};white-space:nowrap;">${Number(p.units) || 0} sold</td>
                  </tr>`,
                )
                .join('')}
            </table>`
          : '',
        button('Open dashboard', appLink('/admin')),
      ].join(''),
    }),
  };
};

export const contactReplyEmail = ({ name, reply, original }) => ({
  subject: 'Re: your message to Glome',
  html: layout({
    preheader: 'We replied to your message.',
    content: [
      badge('Customer Support', 'info'),
      heading('Our reply'),
      paragraph(`Hi ${escapeHtml(firstNameOf(name))},`),
      paragraph(escapeHtml(reply).replace(/\n/g, '<br>')),
      `<blockquote style="margin:20px 0 0;padding:12px 16px;background:${C.cream};border-left:3px solid ${C.caramel};border-radius:0 8px 8px 0;color:${C.muted};font-size:13px;line-height:1.6;overflow-wrap:anywhere;word-break:break-word;">${escapeHtml(original)}</blockquote>`,
    ].join(''),
  }),
});

export const campaignEmail = ({ campaign, unsubscribeUrl }) => ({
  subject: campaign.subject,
  html: layout({
    preheader: campaign.preheader || '',
    unsubscribeUrl,
    content: [
      heading(campaign.headline || campaign.subject),
      (campaign.body || '')
        .split(/\n{2,}/)
        .filter(Boolean)
        .map((block) => paragraph(escapeHtml(block).replace(/\n/g, '<br>')))
        .join(''),
      campaign.couponCode ? couponCallout(campaign.couponCode) : '',
      campaign.ctaLabel && campaign.ctaUrl ? button(campaign.ctaLabel, campaign.ctaUrl) : '',
    ].join(''),
  }),
});

export const staffInviteEmail = ({ name, email, tempPassword, roleName, roleDescription, loginUrl }) => ({
  subject: 'Welcome to the Glome Team - Your Account Credentials',
  html: layout({
    preheader: `You have been added to the Glome team as ${roleName}. Your login details are inside.`,
    content: [
      badge('Team Invitation', 'info'),
      heading(`Welcome to the Team, ${firstNameOf(name)}!`),
      paragraph(
        `You have been invited to join the <strong>Glome Management Team</strong> as <strong>${escapeHtml(roleName)}</strong>.`,
      ),
      roleDescription
        ? infoBox(`<strong>Your Core Responsibilities</strong><br>${escapeHtml(roleDescription)}`, 'accent')
        : '',
      paragraph('Here are your initial credentials to sign in:'),
      `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="width:100%;margin:8px 0 22px;border:1px solid ${C.line};border-radius:12px;background:#ffffff;overflow:hidden;">
        <tr>
          <td class="kv-label" style="padding:14px 16px;border-bottom:1px solid ${C.line};font-size:13px;font-weight:600;color:${C.muted};width:140px;vertical-align:top;">Email / Username</td>
          <td class="kv-value" style="padding:14px 16px;border-bottom:1px solid ${C.line};font-size:14px;font-weight:600;color:${C.forest};vertical-align:top;overflow-wrap:anywhere;word-break:break-word;">${escapeHtml(email)}</td>
        </tr>
        <tr>
          <td class="kv-label" style="padding:14px 16px;font-size:13px;font-weight:600;color:${C.muted};width:140px;vertical-align:top;">Temporary Password</td>
          <td class="kv-value" style="padding:14px 16px;font-size:14px;font-family:Consolas,Monaco,'Courier New',monospace;font-weight:700;color:${C.forest};vertical-align:top;overflow-wrap:anywhere;word-break:break-all;">
            <span style="display:inline-block;background:${C.cream};padding:5px 10px;border-radius:6px;border:1px dashed ${C.caramel};">${escapeHtml(tempPassword)}</span>
          </td>
        </tr>
      </table>`,
      infoBox(
        '<strong>Security Note:</strong> For your protection, you will be prompted to create a new permanent password immediately upon your first sign-in.',
        'warning',
      ),
      button('Sign In & Set Up Password', loginUrl),
      fallbackLink(loginUrl, 'Or navigate directly to:'),
    ].join(''),
  }),
});

export const newsletterConfirmationEmail = ({ confirmUrl }) => ({
  subject: 'Confirm your Glome newsletter subscription',
  html: layout({
    preheader: 'Please confirm your email address to complete your newsletter subscription.',
    content: [
      badge('Newsletter Confirmation', 'caramel'),
      heading('Confirm your subscription'),
      paragraph(
        'Thank you for signing up for the Glome newsletter! Please confirm your email address to receive exclusive previews, editorial releases, and member privileges.',
      ),
      button('Confirm subscription', confirmUrl),
      fallbackLink(confirmUrl, 'Or open this confirmation link in your browser:'),
      paragraph(
        'If you did not request this newsletter subscription, you can safely ignore this email and you will not be subscribed.',
        'muted',
      ),
    ].join(''),
  }),
});
