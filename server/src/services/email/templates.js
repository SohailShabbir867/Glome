import { appLink, button, escapeHtml, heading, layout, money, paragraph } from './layout.js';

const C = { forest: '#012D1D', line: '#E8E2D9', muted: '#596b63', cream: '#F7F4EF' };

const itemRows = (items, currency) =>
  items
    .map(
      (i) => `<tr>
        <td style="padding:10px 0;border-bottom:1px solid ${C.line};font-size:14px;color:${C.forest};">
          <strong>${escapeHtml(i.name)}</strong><br>
          <span style="color:${C.muted};font-size:13px;">${[i.size, i.color].filter(Boolean).map(escapeHtml).join(' · ')} · Qty ${i.quantity}</span>
        </td>
        <td align="right" style="padding:10px 0;border-bottom:1px solid ${C.line};font-size:14px;color:${C.forest};">${money(i.price * i.quantity, currency)}</td>
      </tr>`,
    )
    .join('');

const itemTable = (items, currency) =>
  `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:8px 0 20px;">${itemRows(items, currency)}</table>`;

const totalsTable = (order, currency) => {
  const row = (label, value, bold) =>
    `<tr><td style="padding:4px 0;font-size:14px;color:${bold ? C.forest : C.muted};${bold ? 'font-weight:700;' : ''}">${label}</td><td align="right" style="padding:4px 0;font-size:14px;color:${C.forest};${bold ? 'font-weight:700;' : ''}">${value}</td></tr>`;
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:24px;">
    ${row('Subtotal', money(order.subtotal, currency))}
    ${order.discount ? row(`Discount${order.couponCode ? ` (${escapeHtml(order.couponCode)})` : ''}`, `-${money(order.discount, currency)}`) : ''}
    ${row('Shipping', order.shippingFee ? money(order.shippingFee, currency) : 'Free')}
    ${order.tax ? row('Tax', money(order.tax, currency)) : ''}
    ${row('Total', money(order.total, currency), true)}
  </table>`;
};

export const welcomeEmail = ({ name, couponCode }) => ({
  subject: 'Welcome to Glome',
  html: layout({
    preheader: 'Your account is ready. Here is a little something for your first order.',
    content: [
      heading(`Welcome, ${name.split(' ')[0]}`),
      paragraph(
        'Your Glome account is ready. Save your favourites, track every order and check out in a few taps.',
      ),
      couponCode
        ? paragraph(
            `Use code <strong>${escapeHtml(couponCode)}</strong> at checkout for 10% off your first order.`,
          )
        : '',
      button('Start shopping', appLink('/shop')),
    ].join(''),
  }),
});

export const verificationEmail = ({ name, verifyUrl }) => ({
  subject: 'Verify your email address',
  html: layout({
    preheader: 'Please confirm your email address to complete your Glome account.',
    content: [
      heading(`Verify your email, ${name.split(' ')[0]}`),
      paragraph(
        'Please confirm your email address so we can keep your account secure and send you order updates.',
      ),
      button('Verify Email Address', verifyUrl),
      paragraph('Or open this link:'),
      paragraph(`<a href="${escapeHtml(verifyUrl)}" style="color:${C.forest};word-break:break-all;">${escapeHtml(verifyUrl)}</a>`),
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
    'Bank transfer', bank.bankName, bank.accountTitle,
    bank.accountNumber && 'Account number ' + bank.accountNumber,
    bank.iban && 'IBAN ' + bank.iban, bank.instructions,
  ].filter(Boolean).map(escapeHtml).join('<br>');
};

export const orderConfirmationEmail = ({ order, name, currency, bankDetails }) => ({
  subject: 'Order ' + order.orderNumber + ' received',
  html: layout({
    preheader: `We received your order ${order.orderNumber}.`,
    content: [
      heading('Thanks for your order'),
      paragraph(
        `Hi ${escapeHtml(name.split(' ')[0])}, we received order <strong>${escapeHtml(order.orderNumber)}</strong>. We will email you again when it ships.`,
      ),
      itemTable(order.items, currency),
      totalsTable(order, currency),
      paragraph(
        `<strong>Delivering to</strong><br>${escapeHtml(order.shippingAddress.fullName)}<br>${escapeHtml(order.shippingAddress.line1)}, ${escapeHtml(order.shippingAddress.city)}`,
      ),
      paragraph('<strong>Payment</strong><br>' + orderPaymentText(order, bankDetails)),
      button('View your order', appLink(`/account/orders/${order._id}`)),
    ].join(''),
  }),
});

const STATUS_COPY = {
  confirmed: ['Your order is confirmed', 'We confirmed your order and will start packing it shortly.'],
  processing: ['We are packing your order', 'Your items are being picked and packed.'],
  shipped: ['Your order is on its way', 'Your order has left our warehouse with the courier.'],
  out_for_delivery: ['Out for delivery', 'The courier is on the way to you. Keep your phone nearby.'],
  delivered: ['Delivered', 'Your order has been delivered. We hope you love it.'],
  cancelled: ['Your order was cancelled', 'Your order was cancelled. Any payment will be refunded.'],
  returned: ['Your return was received', 'We received your return and updated your order.'],
};

export const orderStatusEmail = ({ order, name }) => {
  const [title, text] = STATUS_COPY[order.status] || ['Order update', 'Your order status changed.'];
  return {
    subject: `${title} · ${order.orderNumber}`,
    html: layout({
      preheader: text,
      content: [
        heading(title),
        paragraph(`Hi ${escapeHtml(name.split(' ')[0])}, ${text}`),
        order.tracking?.trackingNumber
          ? paragraph(
              `<strong>Tracking</strong><br>${escapeHtml(order.tracking.courier || 'Courier')}: ${escapeHtml(order.tracking.trackingNumber)}`,
            )
          : '',
        order.status === 'cancelled' && order.cancelReason
          ? paragraph(`<strong>Reason</strong><br>${escapeHtml(order.cancelReason)}`)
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
      heading('Reset your password'),
      paragraph(
        `Hi ${escapeHtml(name.split(' ')[0])}, we got a request to reset your password. This link works for 30 minutes.`,
      ),
      button('Choose a new password', resetUrl),
      paragraph(
        `<span style="color:${C.muted};font-size:13px;">If you did not ask for this, you can ignore this email. Your password will not change.</span>`,
      ),
    ].join(''),
  }),
});

export const abandonedCartEmail = ({ name, items, currency, couponCode }) => ({
  subject: 'You left something in your bag',
  html: layout({
    preheader: 'Your picks are still waiting for you.',
    content: [
      heading('Still thinking it over?'),
      paragraph(
        `Hi ${escapeHtml(name.split(' ')[0])}, the items below are still in your bag. Stock moves quickly, so grab them while your size is available.`,
      ),
      itemTable(items, currency),
      couponCode
        ? paragraph(`Complete your order today with code <strong>${escapeHtml(couponCode)}</strong>.`)
        : '',
      button('Return to your bag', appLink('/cart')),
    ].join(''),
  }),
});

export const reviewRequestEmail = ({ name, order }) => ({
  subject: 'How are your new pieces?',
  html: layout({
    preheader: 'Tell other shoppers what you think.',
    content: [
      heading('How did we do?'),
      paragraph(
        `Hi ${escapeHtml(name.split(' ')[0])}, your order <strong>${escapeHtml(order.orderNumber)}</strong> arrived a few days ago. A short review helps other shoppers choose with confidence.`,
      ),
      order.items
        .slice(0, 3)
        .map(
          (i) =>
            `<p style="margin:0 0 10px;font-size:14px;"><a href="${appLink(`/product/${i.slug}#reviews`)}" style="color:#8E4E14;font-weight:700;">Review ${escapeHtml(i.name)}</a></p>`,
        )
        .join(''),
    ].join(''),
  }),
});

export const winBackEmail = ({ name, couponCode, unsubscribeUrl }) => ({
  subject: 'We saved something for you',
  html: layout({
    preheader: 'A thank-you for being part of Glome.',
    unsubscribeUrl,
    content: [
      heading('It has been a while'),
      paragraph(
        `Hi ${escapeHtml(name.split(' ')[0])}, new arrivals just landed and we would love to see you back.`,
      ),
      couponCode
        ? paragraph(
            `Here is <strong>${escapeHtml(couponCode)}</strong> for 15% off your next order. It is valid for 14 days.`,
          )
        : '',
      button('See what is new', appLink('/shop?sort=newest')),
    ].join(''),
  }),
});

export const lowStockEmail = ({ products }) => ({
  subject: `Low stock alert: ${products.length} product${products.length === 1 ? '' : 's'}`,
  html: layout({
    preheader: 'Some products are running low.',
    content: [
      heading('Products to restock'),
      paragraph('These products are at or below their low stock threshold.'),
      `<table role="presentation" width="100%" cellspacing="0" cellpadding="0">${products
        .map(
          (p) =>
            `<tr><td style="padding:8px 0;border-bottom:1px solid ${C.line};font-size:14px;color:${C.forest};">${escapeHtml(p.name)}</td><td align="right" style="padding:8px 0;border-bottom:1px solid ${C.line};font-size:14px;font-weight:700;color:#8E4E14;">${p.totalStock} left</td></tr>`,
        )
        .join('')}</table>`,
      '<p></p>',
      button('Open inventory', appLink('/admin/inventory')),
    ].join(''),
  }),
});

export const weeklyDigestEmail = ({ stats, topProducts, currency }) => ({
  subject: 'Your Glome week in numbers',
  html: layout({
    preheader: `${money(stats.revenue, currency)} in revenue from ${stats.orders} orders.`,
    content: [
      heading('Your week in numbers'),
      `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:20px;"><tr>
        ${[
          ['Revenue', money(stats.revenue, currency)],
          ['Orders', stats.orders],
          ['New customers', stats.newCustomers],
        ]
          .map(
            ([label, value]) =>
              `<td style="padding:14px;background:${C.cream};border-radius:12px;"><div style="font-size:12px;color:${C.muted};">${label}</div><div style="font-size:22px;font-weight:700;color:${C.forest};font-family:Georgia,serif;">${value}</div></td><td width="8"></td>`,
          )
          .join('')}
      </tr></table>`,
      topProducts.length ? paragraph('<strong>Best sellers this week</strong>') : '',
      topProducts
        .map(
          (p) =>
            `<p style="margin:0 0 6px;font-size:14px;color:${C.forest};">${escapeHtml(p.name)} <span style="color:${C.muted};">· ${p.units} sold</span></p>`,
        )
        .join(''),
      '<p></p>',
      button('Open dashboard', appLink('/admin')),
    ].join(''),
  }),
});

export const contactReplyEmail = ({ name, reply, original }) => ({
  subject: 'Re: your message to Glome',
  html: layout({
    preheader: 'We replied to your message.',
    content: [
      heading('Our reply'),
      paragraph(`Hi ${escapeHtml(name.split(' ')[0])},`),
      paragraph(escapeHtml(reply).replace(/\n/g, '<br>')),
      `<blockquote style="margin:20px 0 0;padding:12px 16px;border-left:3px solid ${C.line};color:${C.muted};font-size:13px;">${escapeHtml(original)}</blockquote>`,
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
      campaign.body
        .split(/\n{2,}/)
        .map((block) => paragraph(escapeHtml(block).replace(/\n/g, '<br>')))
        .join(''),
      campaign.couponCode
        ? `<p style="margin:0 0 20px;padding:14px 18px;background:${C.cream};border:1px dashed #8E4E14;border-radius:12px;font-size:15px;color:${C.forest};text-align:center;">Use code <strong style="letter-spacing:1px;">${escapeHtml(campaign.couponCode)}</strong> at checkout</p>`
        : '',
      campaign.ctaLabel && campaign.ctaUrl ? button(campaign.ctaLabel, campaign.ctaUrl) : '',
    ].join(''),
  }),
});

export const staffInviteEmail = ({ name, email, tempPassword, roleName, roleDescription, loginUrl }) => ({
  subject: `Welcome to the Glome Team - Your Account Credentials`,
  html: layout({
    preheader: `You have been added to the Glome team as ${escapeHtml(roleName)}. Your login details are inside.`,
    content: [
      heading(`Welcome to the Team, ${escapeHtml(name.split(' ')[0])}!`),
      paragraph(
        `You have been invited to join the <strong>Glome Management Team</strong> as <strong>${escapeHtml(roleName)}</strong>.`
      ),
      roleDescription
        ? `<div style="margin:12px 0 20px;padding:12px 16px;background:${C.cream};border-left:4px solid #8E4E14;border-radius:6px;font-size:14px;color:${C.forest};line-height:1.5;">
            <strong>Your Core Responsibilities:</strong><br>${escapeHtml(roleDescription)}
          </div>`
        : '',
      paragraph('Here are your initial credentials to sign in:'),
      `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:16px 0 24px;border:1px solid ${C.line};border-radius:12px;background:#ffffff;overflow:hidden;">
        <tr>
          <td style="padding:14px 18px;border-bottom:1px solid ${C.line};font-size:14px;color:${C.muted};width:140px;">Email / Username</td>
          <td style="padding:14px 18px;border-bottom:1px solid ${C.line};font-size:14px;font-weight:600;color:${C.forest};">${escapeHtml(email)}</td>
        </tr>
        <tr>
          <td style="padding:14px 18px;font-size:14px;color:${C.muted};">Temporary Password</td>
          <td style="padding:14px 18px;font-size:15px;font-family:monospace;font-weight:700;color:#012D1D;"><span style="background:${C.cream};padding:4px 10px;border-radius:6px;border:1px dashed #8E4E14;">${escapeHtml(tempPassword)}</span></td>
        </tr>
      </table>`,
      paragraph(
        '<strong>Security Note:</strong> For your protection, you will be prompted to create your new permanent password immediately upon your first sign in.'
      ),
      button('Sign In & Set Up Password', loginUrl),
      paragraph(
        `<span style="color:${C.muted};font-size:12px;">Or navigate directly to: <a href="${escapeHtml(loginUrl)}" style="color:${C.forest};word-break:break-all;">${escapeHtml(loginUrl)}</a></span>`
      ),
    ].join(''),
  }),
});

export const newsletterConfirmationEmail = ({ confirmUrl }) => ({
  subject: 'Confirm your Glome newsletter subscription',
  html: layout({
    preheader: 'Please confirm your email address to complete your newsletter subscription.',
    content: [
      heading('Confirm your subscription'),
      paragraph(
        'Thank you for signing up for the Glome newsletter! Please confirm your email address to receive exclusive previews, editorial releases, and member privileges.',
      ),
      button('Confirm subscription', confirmUrl),
      paragraph(
        'If you did not request this newsletter subscription, you can safely ignore this email and you will not be subscribed.',
        'muted',
      ),
    ].join(''),
  }),
});


