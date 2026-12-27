import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET ||= 'test-access-secret-must-be-at-least-32-chars-long';
process.env.JWT_REFRESH_SECRET ||= 'test-refresh-secret-must-be-at-least-32-chars-long';
process.env.APP_URL ||= 'https://glome.devsohail.tech';

const tpl = await import('../src/services/email/templates.js');

const sampleOrder = {
  _id: '6b3163421a77ed02f532369d',
  orderNumber: 'GL-261228-10001',
  status: 'shipped',
  subtotal: 190,
  discount: 19,
  couponCode: 'WELCOME10',
  shippingFee: 0,
  tax: 0,
  total: 171,
  items: [
    { name: 'Full-Grain Heritage Leather Sneaker <Limited>', slug: 'heritage-sneaker', size: '42', color: 'Obsidian', quantity: 1, price: 190 },
  ],
  shippingAddress: { fullName: 'Sohail Shabbir', line1: '123 Main Blvd', city: 'Lahore' },
  payment: { method: 'cod' },
  tracking: { courier: 'TCS', trackingNumber: 'TCS-998877665544332211' },
};

const allRenderedTemplates = [
  ['welcomeEmail', tpl.welcomeEmail({ name: 'Sohail Shabbir', couponCode: 'WELCOME10' })],
  ['verificationEmail', tpl.verificationEmail({ name: 'Sohail', verifyUrl: 'https://glome.devsohail.tech/verify-email/abc123token' })],
  ['orderConfirmationEmail', tpl.orderConfirmationEmail({ order: sampleOrder, name: 'Sohail', currency: 'USD', bankDetails: null })],
  ['orderStatusEmail', tpl.orderStatusEmail({ order: sampleOrder, name: 'Sohail' })],
  ['passwordResetEmail', tpl.passwordResetEmail({ name: 'Sohail', resetUrl: 'https://glome.devsohail.tech/reset-password/xyz987token' })],
  ['abandonedCartEmail', tpl.abandonedCartEmail({ name: 'Sohail', items: sampleOrder.items, currency: 'USD', couponCode: 'SAVE10' })],
  ['reviewRequestEmail', tpl.reviewRequestEmail({ name: 'Sohail', order: sampleOrder })],
  ['winBackEmail', tpl.winBackEmail({ name: 'Sohail', couponCode: 'COMEBACK15', unsubscribeUrl: 'https://glome.devsohail.tech/unsubscribe/u.1.sig' })],
  ['lowStockEmail', tpl.lowStockEmail({ products: [{ name: 'Heritage Loafer & Co', totalStock: 0 }, { name: 'Runner <Pro>', totalStock: 3 }] })],
  ['weeklyDigestEmail', tpl.weeklyDigestEmail({ stats: { revenue: 12450, orders: 84, newCustomers: 29 }, topProducts: [{ name: 'Runner Pro', units: 21 }], currency: 'USD' })],
  ['contactReplyEmail', tpl.contactReplyEmail({ name: 'Sohail', reply: 'We have shipped your order.\nLet us know if you need help.', original: 'Where is my order <script>alert(1)</script>?' })],
  ['campaignEmail', tpl.campaignEmail({ campaign: { subject: 'Winter Drop', headline: 'Winter Drop', body: 'New styles just arrived.\n\nShop the collection today.', couponCode: 'WINTER15', ctaLabel: 'Shop Now', ctaUrl: 'https://glome.devsohail.tech/shop' }, unsubscribeUrl: 'https://glome.devsohail.tech/unsubscribe/s.tok' })],
  ['staffInviteEmail', tpl.staffInviteEmail({ name: 'Ali & Sons', email: 'very.long.staff.address+ops@glome.devsohail.tech', tempPassword: 'Temp#Pass1234567890', roleName: 'Sales & Ops', roleDescription: 'Manage orders & support', loginUrl: 'https://glome.devsohail.tech/login' })],
  ['newsletterConfirmationEmail', tpl.newsletterConfirmationEmail({ confirmUrl: 'https://glome.devsohail.tech/newsletter/confirm/tok123' })],
];

test('every email and alert template includes responsive viewport, media queries, and mobile classes', () => {
  for (const [label, mail] of allRenderedTemplates) {
    assert.ok(mail.subject, `${label} must define a subject`);
    assert.match(mail.html, /<meta name="viewport" content="width=device-width, initial-scale=1\.0">/, `${label} missing viewport meta`);
    assert.match(mail.html, /<meta name="x-apple-disable-message-reformatting">/, `${label} missing Apple Mail reformatting meta`);
    assert.match(mail.html, /@media only screen and \(max-width: 600px\)/, `${label} missing mobile media query`);
    assert.match(mail.html, /class="email-shell"/, `${label} missing email-shell class`);
    assert.match(mail.html, /class="email-body"/, `${label} missing email-body class`);
    assert.match(mail.html, /class="email-h1"/, `${label} missing responsive heading class`);
    assert.doesNotMatch(mail.html, /<script>/i, `${label} leaked unescaped script tag`);
  }
});

test('weeklyDigestEmail stacks KPI cards cleanly on mobile without trailing spacer cells', () => {
  const { html } = tpl.weeklyDigestEmail({
    stats: { revenue: 12450, orders: 84, newCustomers: 29 },
    topProducts: [{ name: 'Runner Pro', units: 21 }],
    currency: 'USD',
  });
  const cols = html.match(/class="stack-col"/g) || [];
  const spacers = html.match(/class="stack-spacer"/g) || [];
  assert.equal(cols.length, 3);
  assert.equal(spacers.length, 2, 'must have exactly 2 spacers between 3 KPI cards');
});

test('staffInviteEmail uses mobile-stacking credential rows and never double-escapes names or roles', () => {
  const { html } = tpl.staffInviteEmail({
    name: 'Ali & Sons',
    email: 'staff@glome.devsohail.tech',
    tempPassword: 'Temp<Pass>&123',
    roleName: 'Sales & Ops',
    roleDescription: 'Orders & Fulfillment',
    loginUrl: 'https://glome.devsohail.tech/login',
  });
  assert.match(html, /class="kv-label"/);
  assert.match(html, /class="kv-value"/);
  assert.doesNotMatch(html, /&amp;amp;/, 'must not double-escape ampersands');
  assert.match(html, /Sales &amp; Ops/);
  assert.match(html, /Temp&lt;Pass&gt;&amp;123/);
});

test('lowStockEmail renders mobile-safe stock pills for sold-out and low-stock products', () => {
  const { html, subject } = tpl.lowStockEmail({
    products: [
      { name: 'Sold Out Sneaker', totalStock: 0 },
      { name: 'Almost Gone Boot', totalStock: 2 },
    ],
  });
  assert.equal(subject, 'Low stock alert: 2 products');
  assert.match(html, /Sold out/);
  assert.match(html, /2 left/);
  assert.match(html, /white-space:nowrap/);
  assert.match(html, /class="email-btn"/);
});

test('newsletterConfirmationEmail renders muted disclaimer and fallback link', () => {
  const { html } = tpl.newsletterConfirmationEmail({
    confirmUrl: 'https://glome.devsohail.tech/newsletter/confirm/sample-token',
  });
  assert.match(html, /font-size:13px;line-height:1\.6;color:#596b63/);
  assert.match(html, /word-break:break-all/);
  assert.match(html, /class="email-btn"/);
});
