import { z } from 'zod';
import { objectId, pageQuery, addressBody } from './common.js';
import { ORDER_STATUS_LIST } from '../constants/orderStatus.js';
import { PAYMENT_METHOD } from '../constants/index.js';

const cartLine = z.object({
  productId: objectId,
  variantId: objectId,
  quantity: z.coerce.number().int().min(1).max(20),
});

export const quoteBody = z.object({
  items: z.array(cartLine).min(1, 'Your bag is empty').max(50),
  couponCode: z.string().trim().max(30).optional(),
});

export const placeOrderBody = z
  .object({
    items: z.array(cartLine).min(1, 'Your bag is empty').max(50),
    couponCode: z.string().trim().max(30).optional(),
    paymentMethod: z.enum(Object.values(PAYMENT_METHOD)).default(PAYMENT_METHOD.COD),
    addressId: objectId.optional(),
    address: addressBody.optional(),
    saveAddress: z.boolean().optional(),
    customerNote: z.string().trim().max(500).optional(),
    idempotencyKey: z.string().trim().max(100).optional(),
  })
  .refine((v) => v.addressId || v.address, { message: 'Add a delivery address', path: ['address'] });

export const myOrdersQuery = z.object({
  ...pageQuery,
  limit: z.coerce.number().int().min(1).max(50).default(10),
  orderNumber: z.string().trim().max(60).optional(),
  q: z.string().trim().max(80).optional(),
});

const date = z.coerce.date();

export const staffOrdersQuery = z.object({
  ...pageQuery,
  q: z.string().trim().max(80).optional(),
  status: z.string().trim().optional(), // comma separated
  paymentStatus: z.enum(['pending', 'paid', 'failed', 'refunded']).optional(),
  mine: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  unassigned: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  from: date.optional(),
  to: date.optional(),
});

export const statusBody = z.object({
  status: z.enum(ORDER_STATUS_LIST),
  note: z.string().trim().max(300).optional(),
  cancelReason: z.string().trim().max(300).optional(),
  tracking: z
    .object({
      courier: z.string().trim().max(60).optional(),
      trackingNumber: z.string().trim().max(60).optional(),
    })
    .optional(),
});

export const cancelBody = z.object({ reason: z.string().trim().max(300).optional() });

export const assignBody = z.object({ assigneeId: objectId.nullable() });

export const noteBody = z.object({ internalNote: z.string().trim().max(1000) });

export const paidBody = z.object({ reference: z.string().trim().max(80).optional() });

export const refundBody = z.object({
  amount: z.coerce.number().positive().optional(),
  reason: z.string().trim().max(300).optional(),
  reference: z.string().trim().max(80).optional(),
});

export const couponValidateBody = z.object({
  code: z.string().trim().min(1).max(30),
  items: z.array(cartLine).min(1).max(50),
});

const couponShape = z.object({
    code: z.string().trim().min(3).max(30).regex(/^[A-Za-z0-9_-]+$/, 'Use letters, numbers, - or _'),
    description: z.string().trim().max(200).optional(),
    type: z.enum(['percent', 'fixed']),
    value: z.coerce.number().positive(),
    minOrderAmount: z.coerce.number().min(0).optional(),
    maxDiscount: z.coerce.number().min(0).optional(),
    usageLimit: z.coerce.number().int().min(1).optional(),
    perUserLimit: z.coerce.number().int().min(1).optional(),
    startsAt: z.coerce.date().optional(),
    expiresAt: z.coerce.date().optional(),
    isActive: z.boolean().optional(),
});

export const couponBody = couponShape
  .refine((v) => v.type !== 'percent' || v.value <= 100, {
    message: 'A percentage cannot be more than 100',
    path: ['value'],
  })
  .refine((v) => !v.startsAt || !v.expiresAt || new Date(v.startsAt) < new Date(v.expiresAt), {
    message: 'Expiration date must be after start date',
    path: ['expiresAt'],
  });

export const couponUpdateBody = couponShape
  .partial()
  .refine((v) => v.type !== 'percent' || v.value === undefined || v.value <= 100, {
    message: 'A percentage cannot be more than 100',
    path: ['value'],
  })
  .refine((v) => !v.startsAt || !v.expiresAt || new Date(v.startsAt) < new Date(v.expiresAt), {
    message: 'Expiration date must be after start date',
    path: ['expiresAt'],
  });
