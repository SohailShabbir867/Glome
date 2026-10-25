import { z } from 'zod';
import { asyncHandler } from '../utils/asyncHandler.js';
import { sendSuccess } from '../utils/apiResponse.js';
import * as analytics from '../services/analytics.service.js';
import { Event } from '../models/Event.model.js';
import { OWNER_ROLES } from '../constants/roles.js';

export const rangeQuery = z.object({ range: z.enum(['7d', '30d', '90d', '12m']).default('30d') });

export const trackBody = z.object({
  type: z.enum(['product_view', 'add_to_cart', 'begin_checkout']),
  productId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid productId format').optional(),
  sessionId: z.string().min(8).max(64),
});

export const adminDashboard = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await analytics.getAdminDashboard(req.validated.query.range) }),
);

export const salesDashboard = asyncHandler(async (req, res) =>
  sendSuccess(res, { data: await analytics.getSalesDashboard(req.user, req.validated.query.range) }),
);

export const overview = asyncHandler(async (req, res) => {
  const data = await analytics.getOverview(req.validated.query.range);
  if (!OWNER_ROLES.includes(req.user?.role)) {
    if (data.kpis?.profit) delete data.kpis.profit;
  }
  return sendSuccess(res, { data });
});

// Fire-and-forget from the storefront. A tracking failure must never be visible to shoppers.
export const track = asyncHandler(async (req, res) => {
  const { type, productId, sessionId } = req.validated.body;
  await Event.create({ type, product: productId, sessionId, user: req.user?._id }).catch(() => {});
  res.status(204).end();
});
