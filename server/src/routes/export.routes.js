import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../middlewares/validate.middleware.js';
import { protect, authorize } from '../middlewares/auth.middleware.js';
import { ROLES, OWNER_ROLES, SALES_ROLES, PERMISSIONS } from '../constants/roles.js';
import { idParams } from '../validators/common.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { ApiError } from '../utils/ApiError.js';
import { Order } from '../models/Order.model.js';
import { User } from '../models/User.model.js';
import * as exporter from '../services/export.service.js';
import { audit } from '../services/audit.service.js';

const router = Router();

const sendCsv = (res, name, csv) => {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${name}-${new Date().toISOString().slice(0, 10)}.csv"`);
  // The BOM makes Excel read non-English names correctly.
  res.send(`﻿${csv}`);
};

const sendInvoice = async (res, order) => {
  const customer = await User.findById(order.user).select('email').lean();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="invoice-${order.orderNumber}.pdf"`);
  await exporter.buildInvoice(order, customer, res);
};

// ---- Invoices ------------------------------------------------------------------------------------
router.get(
  '/orders/mine/:id/invoice',
  protect,
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const order = await Order.findOne({ _id: req.params.id, user: req.user._id }).lean();
    if (!order) throw ApiError.notFound('Order not found');
    await sendInvoice(res, order);
  }),
);

router.get(
  '/staff/orders/:id/invoice',
  protect,
  authorize(SALES_ROLES, 'orders'),
  validate({ params: idParams }),
  asyncHandler(async (req, res) => {
    const order = await Order.findById(req.params.id).lean();
    if (!order) throw ApiError.notFound('Order not found');
    await sendInvoice(res, order);
  }),
);

// ---- CSV exports (owner only: they contain customer data) --------------------------------------------
const exportQuery = z.object({ from: z.coerce.date().optional(), to: z.coerce.date().optional() });

router.get(
  '/staff/export/orders',
  protect,
  authorize(OWNER_ROLES, PERMISSIONS.EXPORTS_MANAGE),
  validate({ query: exportQuery }),
  asyncHandler(async (req, res) => {
    await audit(req, { action: 'export.orders', entity: 'Order' });
    sendCsv(res, 'orders', await exporter.ordersCsv(req.validated.query));
  }),
);

router.get(
  '/staff/export/customers',
  protect,
  authorize(OWNER_ROLES, PERMISSIONS.EXPORTS_MANAGE),
  asyncHandler(async (req, res) => {
    await audit(req, { action: 'export.customers', entity: 'User' });
    sendCsv(res, 'customers', await exporter.customersCsv());
  }),
);

router.get(
  '/staff/export/products',
  protect,
  authorize(OWNER_ROLES, PERMISSIONS.EXPORTS_MANAGE),
  asyncHandler(async (req, res) => {
    await audit(req, { action: 'export.products', entity: 'Product' });
    sendCsv(res, 'products', await exporter.productsCsv());
  }),
);

export default router;
