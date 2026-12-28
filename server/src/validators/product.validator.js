import { z } from 'zod';
import { objectId, pageQuery } from './common.js';
import { PRODUCT_STATUS_LIST } from '../constants/index.js';

// "a,b,c" or repeated ?brand=a&brand=b -> ['a','b','c']
const list = z
  .union([z.string(), z.array(z.string())])
  .transform((v) => (Array.isArray(v) ? v : v.split(',')).map((s) => s.trim()).filter(Boolean))
  .optional();

const flag = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1')
  .optional();

export const listQuery = z.object({
  ...pageQuery,
  limit: z.coerce.number().int().min(1).max(100).default(12),
  q: z.string().trim().max(100).optional(),
  category: z.string().trim().optional(),
  audience: z.enum(['men', 'women', 'kids', 'unisex']).optional(),
  brand: list,
  size: list,
  color: list,
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  minRating: z.coerce.number().min(1).max(5).optional(),
  inStock: flag,
  onSale: flag,
  // Bound saved product lookups and accept only known discount ranges.
  ids: z.string().max(2499).transform((s) => s.split(',')).pipe(z.array(objectId).min(1).max(100)).optional(),
  saleTier: z.enum(['major', 'medium']).optional(),
  featured: flag,
  trending: flag,
  sort: z.enum(['discount', 'newest', 'popular', 'rating', 'price_asc', 'price_desc', 'name']).optional(),
});

export const facetQuery = z.object({
  category: z.string().trim().optional(),
  audience: z.enum(['men', 'women', 'kids', 'unisex']).optional(),
});

export const adminListQuery = z.object({
  ...pageQuery,
  q: z.string().trim().max(100).optional(),
  category: objectId.optional(),
  status: z.enum(PRODUCT_STATUS_LIST).optional(),
  lowStock: flag,
  trending: flag,
  featured: flag,
});

export const inventoryQuery = z.object({
  ...pageQuery,
  limit: z.coerce.number().int().min(1).max(100).default(25),
  q: z.string().trim().max(100).optional(),
  lowOnly: flag,
});

const variant = z.object({
  _id: objectId.optional(),
  sku: z.string().trim().min(2).max(40),
  size: z.string().trim().min(1).max(20),
  color: z.object({
    name: z.string().trim().min(1).max(40),
    hex: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/, 'Use a hex colour like #14211d')
      .optional(),
  }),
  stock: z.coerce.number().int().min(0).optional(),
  priceOverride: z.coerce.number().min(0).optional(),
});

const imageUrlSchema = z
  .string()
  .trim()
  .min(1, 'Image URL cannot be empty')
  .max(1000)
  .refine(
    (u) =>
      /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(u) ||
      // Allow only server-issued content hashes for local database images.
      /^\/api\/v1\/media\/[a-f0-9]{64}\.webp$/.test(u) ||
      /^\/uploads\/[A-Za-z0-9_.-]+$/i.test(u),
    { message: 'Provide a valid image URL (http/https or /uploads/ filename)' },
  );

const image = z.object({
  url: imageUrlSchema,
  publicId: z.string().optional(),
  color: z.string().trim().min(1).max(80).optional(),
  thumbnail: imageUrlSchema.optional(),
  alt: z.string().max(160).optional(),
});

export const productBody = z.object({
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().min(10).max(5000),
  brand: z.string().trim().max(60).optional(),
  category: objectId,
  audience: z.enum(['men', 'women', 'kids', 'unisex']).optional(),
  price: z.coerce.number().min(0),
  costPrice: z.coerce.number().min(0).optional(),
  discountPercent: z.coerce.number().min(0).max(90).optional(),
  images: z.array(image).min(1, 'Add at least one image').max(10),
  variants: z.array(variant).min(1, 'Add at least one size and colour').max(60),
  specifications: z.record(z.string(), z.string()).optional(),
  tags: z.array(z.string().trim().toLowerCase()).max(20).optional(),
  isFeatured: z.boolean().optional(),
  isTrending: z.boolean().optional(),
  status: z.enum(PRODUCT_STATUS_LIST).optional(),
  isActive: z.boolean().optional(),
  lowStockThreshold: z.coerce.number().int().min(0).optional(),
});

export const productUpdateBody = productBody.partial();

export const stockBody = z
  .object({
    variantId: objectId,
    delta: z.coerce.number().int().optional(),
    set: z.coerce.number().int().min(0).optional(),
    reason: z.enum(['restock', 'adjustment', 'return']).optional(),
    note: z.string().max(200).optional(),
  })
  .refine((v) => (v.delta === undefined) !== (v.set === undefined), {
    message: 'Send either delta or set',
  });

export const categoryBody = z.object({
  name: z.string().trim().min(2).max(80),
  parent: objectId.nullable().optional(),
  description: z.string().trim().max(500).optional(),
  image: z.object({ url: imageUrlSchema, publicId: z.string().optional() }).optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().optional(),
});
