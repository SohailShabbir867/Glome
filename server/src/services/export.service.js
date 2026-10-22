import PDFDocument from 'pdfkit';
import { Order } from '../models/Order.model.js';
import { User } from '../models/User.model.js';
import { Product } from '../models/Product.model.js';
import { ROLES } from '../constants/roles.js';
import { getSettings } from './settings.service.js';

// Spreadsheet apps run text that starts with = + - @ as a formula. Customers can type
// anything into their name or address, so every cell is neutralised before it is exported.
const cell = (value) => {
  if (value === null || value === undefined) return '';
  let text = value instanceof Date ? value.toISOString() : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

const toCsv = (columns, rows) =>
  [columns.map((c) => cell(c.label)).join(','), ...rows.map((r) => columns.map((c) => cell(c.value(r))).join(','))].join('\r\n');

export const ordersCsv = async ({ from, to }) => {
  const filter = {};
  if (from || to) filter.createdAt = { ...(from && { $gte: from }), ...(to && { $lte: to }) };
  const orders = await Order.find(filter).sort({ createdAt: -1 }).limit(20000).populate('user', 'name email').lean();
  return toCsv(
    [
      { label: 'Order', value: (o) => o.orderNumber },
      { label: 'Date', value: (o) => o.createdAt },
      { label: 'Customer', value: (o) => o.user?.name },
      { label: 'Email', value: (o) => o.user?.email },
      { label: 'City', value: (o) => o.shippingAddress.city },
      { label: 'Status', value: (o) => o.status },
      { label: 'Payment method', value: (o) => o.payment.method },
      { label: 'Payment status', value: (o) => o.payment.status },
      { label: 'Items', value: (o) => o.items.reduce((s, i) => s + i.quantity, 0) },
      { label: 'Subtotal', value: (o) => o.subtotal },
      { label: 'Discount', value: (o) => o.discount },
      { label: 'Shipping', value: (o) => o.shippingFee },
      { label: 'Total', value: (o) => o.total },
      { label: 'Coupon', value: (o) => o.couponCode },
      { label: 'Tracking', value: (o) => o.tracking?.trackingNumber },
    ],
    orders,
  );
};

export const customersCsv = async () => {
  const users = await User.find({ role: ROLES.CUSTOMER }).sort({ createdAt: -1 }).limit(50000).lean();
  return toCsv(
    [
      { label: 'Name', value: (u) => u.name },
      { label: 'Email', value: (u) => u.email },
      { label: 'Phone', value: (u) => u.phone },
      { label: 'Joined', value: (u) => u.createdAt },
      { label: 'Orders', value: (u) => u.stats?.orderCount },
      { label: 'Total spent', value: (u) => u.stats?.totalSpent },
      { label: 'Last order', value: (u) => u.stats?.lastOrderAt },
      { label: 'Marketing emails', value: (u) => (u.marketingOptIn ? 'yes' : 'no') },
      { label: 'Status', value: (u) => u.status },
    ],
    users,
  );
};

export const productsCsv = async () => {
  const products = await Product.find().populate('category', 'name').lean({ virtuals: true });
  const rows = products.flatMap((p) => p.variants.map((v) => ({ p, v })));
  return toCsv(
    [
      { label: 'Product', value: ({ p }) => p.name },
      { label: 'Brand', value: ({ p }) => p.brand },
      { label: 'Category', value: ({ p }) => p.category?.name },
      { label: 'SKU', value: ({ v }) => v.sku },
      { label: 'Size', value: ({ v }) => v.size },
      { label: 'Colour', value: ({ v }) => v.color.name },
      { label: 'Stock', value: ({ v }) => v.stock },
      { label: 'Price', value: ({ p }) => p.price },
      { label: 'Discount %', value: ({ p }) => p.discountPercent },
      { label: 'Cost', value: ({ p }) => p.costPrice },
      { label: 'Active', value: ({ p }) => (p.isActive ? 'yes' : 'no') },
    ],
    rows,
  );
};

// ---- Invoice PDF ------------------------------------------------------------------------------
const FOREST = '#012D1D';
const MUTED = '#596b63';

export const buildInvoice = async (order, customer, res) => {
  const settings = await getSettings();
  const currency = settings.store.currency;
  const money = (n) => new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(n || 0);

  const doc = new PDFDocument({ size: 'A4', margin: 48 });
  doc.pipe(res);

  doc.fillColor(FOREST).font('Times-Bold').fontSize(28).text(settings.store.name, 48, 48);
  doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(`${settings.store.address}\n${settings.store.email} · ${settings.store.phone}`, 48, 82);

  doc.fillColor(FOREST).font('Helvetica-Bold').fontSize(18).text('Invoice', 380, 48, { width: 167, align: 'right' });
  doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(
    `${order.orderNumber}\n${new Date(order.createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`,
    380, 74, { width: 167, align: 'right' },
  );

  doc.moveTo(48, 130).lineTo(547, 130).strokeColor('#E8E2D9').stroke();

  doc.fillColor(MUTED).fontSize(9).text('Billed to', 48, 146);
  doc.fillColor(FOREST).fontSize(10).text(
    `${order.shippingAddress.fullName}\n${customer?.email || ''}\n${order.shippingAddress.line1}${order.shippingAddress.line2 ? `, ${order.shippingAddress.line2}` : ''}\n${order.shippingAddress.city}${order.shippingAddress.postalCode ? ` ${order.shippingAddress.postalCode}` : ''}\n${order.shippingAddress.phone}`,
    48, 160,
  );
  doc.fillColor(MUTED).fontSize(9).text('Payment', 330, 146);
  doc.fillColor(FOREST).fontSize(10).text(
    `${order.payment.method === 'cod' ? 'Cash on delivery' : order.payment.method.replace('_', ' ')}\nStatus: ${order.payment.status}`,
    330, 160,
  );

  let y = 250;
  doc.rect(48, y, 499, 24).fill(FOREST);
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(9);
  doc.text('Item', 58, y + 8).text('Qty', 340, y + 8, { width: 40, align: 'right' }).text('Price', 390, y + 8, { width: 70, align: 'right' }).text('Total', 470, y + 8, { width: 68, align: 'right' });
  y += 32;

  doc.font('Helvetica').fontSize(10).fillColor(FOREST);
  for (const item of order.items) {
    doc.text(item.name, 58, y, { width: 270 });
    doc.fillColor(MUTED).fontSize(8.5).text([item.size, item.color, item.sku].filter(Boolean).join(' · '), 58, y + 13, { width: 270 });
    doc.fillColor(FOREST).fontSize(10)
      .text(String(item.quantity), 340, y, { width: 40, align: 'right' })
      .text(money(item.price), 390, y, { width: 70, align: 'right' })
      .text(money(item.price * item.quantity), 470, y, { width: 68, align: 'right' });
    y += 34;
    doc.moveTo(48, y - 8).lineTo(547, y - 8).strokeColor('#E8E2D9').stroke();
    if (y > 700) { doc.addPage(); y = 60; }
  }

  const line = (label, value, bold) => {
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(bold ? 12 : 10).fillColor(bold ? FOREST : MUTED)
      .text(label, 340, y, { width: 120, align: 'right' }).fillColor(FOREST).text(value, 470, y, { width: 68, align: 'right' });
    y += bold ? 24 : 18;
  };
  y += 6;
  line('Subtotal', money(order.subtotal));
  if (order.discount) line(`Discount${order.couponCode ? ` (${order.couponCode})` : ''}`, `-${money(order.discount)}`);
  line('Shipping', order.shippingFee ? money(order.shippingFee) : 'Free');
  if (order.tax) line('Tax', money(order.tax));
  line('Total', money(order.total), true);

  doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(`Thank you for shopping with ${settings.store.name}.`, 48, 760, { width: 499, align: 'center' });
  doc.end();
};
