import { z } from 'zod';
import { email, password, phone, objectId, pageQuery } from './common.js';
import { STAFF_ROLES } from '../constants/roles.js';

export const reviewBody = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional(),
  body: z.string().trim().min(5, 'Tell us a little more').max(2000),
});

export const reviewListQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(30).default(8),
});

export const contactBody = z.object({
  name: z.string().trim().min(2).max(80),
  email,
  subject: z.string().trim().max(140).optional(),
  message: z.string().trim().min(10, 'Write at least 10 characters').max(3000),
});

export const chatMessageBody = z.object({
  message: z.string().trim().min(1, 'Message cannot be empty').max(3000),
  orderId: objectId.optional(),
});

export const subscribeBody = z.object({ email, source: z.string().max(30).optional() });

export const confirmNewsletterParams = z.object({ token: z.string().min(5).max(200) });

export const unsubscribeParams = z.object({ token: z.string().min(5).max(200) });

export const exchangeBody = z.object({
  orderId: objectId,
  type: z.enum(['exchange', 'return']),
  items: z
    .array(z.object({ orderItemId: objectId, quantity: z.coerce.number().int().min(1) }))
    .min(1, 'Choose at least one item')
    .refine(
      (items) => new Set(items.map((i) => String(i.orderItemId))).size === items.length,
      { message: 'Each item can only be listed once per request' },
    ),
  reason: z.string().trim().min(5, 'Tell us what went wrong').max(500),
  desiredSize: z.string().trim().max(20).optional(),
});

export const exchangeUpdateBody = z.object({
  status: z.enum(['approved', 'rejected', 'received', 'completed']),
  resolutionNote: z.string().trim().max(500).optional(),
});

export const listQuery = z.object({
  ...pageQuery,
  status: z.string().trim().optional(),
  q: z.string().trim().max(80).optional(),
});

export const messageReplyBody = z.object({ body: z.string().trim().min(2).max(3000) });
export const messageStatusBody = z.object({ status: z.enum(['open', 'replied', 'closed']) });

export const customersQuery = z.object({
  ...pageQuery,
  q: z.string().trim().max(80).optional(),
  segment: z.enum(['vip', 'new', 'inactive', 'no_orders', 'blocked']).optional(),
  sort: z.enum(['recent', 'spent', 'orders', 'name']).optional(),
});

export const customerStatusBody = z.object({ status: z.enum(['active', 'blocked']) });

export const staffCreateBody = z.object({
  name: z.string().trim().min(2).max(80),
  email,
  password: password.optional(),
  role: z.enum(STAFF_ROLES),
  phone: phone.optional(),
  title: z.string().trim().max(80).optional(),
  permissions: z.array(z.string()).optional(),
});

export const staffUpdateBody = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  role: z.enum(STAFF_ROLES).optional(),
  phone: phone.optional(),
  title: z.string().trim().max(80).optional(),
  status: z.enum(['active', 'blocked']).optional(),
  permissions: z.array(z.string()).optional(),
});

export const staffPasswordBody = z.object({ password: password.optional() });

export const logQuery = z.object({
  ...pageQuery,
  action: z.string().trim().max(40).optional(),
  type: z.string().trim().max(40).optional(),
  status: z.string().trim().max(20).optional(),
});

export const settingsBody = z.object({
  store: z
    .object({
      // Only the owner settings endpoint can switch demo mode.
      demo: z.boolean(),
      name: z.string().trim().min(1).max(60),
      email: email,
      phone: z.string().trim().max(30),
      address: z.string().trim().max(200),
      currency: z.enum(['USD', 'EUR', 'GBP', 'PKR', 'AED']),
    })
    .partial()
    .optional(),
  shipping: z
    .object({
      flatFee: z.coerce.number().min(0),
      freeShippingThreshold: z.coerce.number().min(0),
    })
    .partial()
    .optional(),
  taxRate: z.coerce.number().min(0).max(40).optional(),
  bankDetails: z
    .object({
      // Changing bank details alone must not publish them.
      enabled: z.boolean(),
      bankName: z.string().trim().max(100),
      accountTitle: z.string().trim().max(100),
      accountNumber: z.string().trim().max(50),
      iban: z.string().trim().max(50),
      instructions: z.string().trim().max(500).optional(),
    })
    .partial()
    .optional(),
  automation: z
    .object({
      welcomeEmail: z.boolean(),
      orderEmails: z.boolean(),
      abandonedCart: z.boolean(),
      abandonedCartAfterHours: z.coerce.number().int().min(1).max(168),
      lowStockAlerts: z.boolean(),
      reviewRequests: z.boolean(),
      reviewRequestAfterDays: z.coerce.number().int().min(1).max(60),
      winBack: z.boolean(),
      winBackAfterDays: z.coerce.number().int().min(7).max(365),
      weeklyDigest: z.boolean(),
    })
    .partial()
    .optional(),
});
