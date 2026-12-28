import mongoose from 'mongoose';
import { Product } from '../models/Product.model.js';
import { Category } from '../models/Category.model.js';
import { StockMovement } from '../models/StockMovement.model.js';
import { Order } from '../models/Order.model.js';
import { Review } from '../models/Review.model.js';
import { Cart } from '../models/Cart.model.js';
import { User } from '../models/User.model.js';
import { PRODUCT_STATUS, PRODUCT_STATUS_LIST } from '../constants/index.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/escapeRegex.js';
import { scheduleRagSync } from './rag.service.js';

const NEW_PRODUCT_DAYS = 30;

// Storefront queries serve only active products and stay compatible with legacy docs lacking `status`.
export const PUBLIC_ACTIVE_FILTER = Object.freeze({
  isActive: true,
  status: { $nin: [PRODUCT_STATUS.DRAFT, PRODUCT_STATUS.ARCHIVED] },
});

export const resolveProductStatus = (product) => {
  if (product?.status && PRODUCT_STATUS_LIST.includes(product.status)) {
    return product.status;
  }
  return product?.isActive === false ? PRODUCT_STATUS.ARCHIVED : PRODUCT_STATUS.ACTIVE;
};

export const normalizeProductStatusInput = (data, existingProduct = null) => {
  const next = { ...data };
  if (next.status !== undefined) {
    next.isActive = next.status === PRODUCT_STATUS.ACTIVE;
  } else if (next.isActive !== undefined) {
    if (next.isActive) {
      next.status = PRODUCT_STATUS.ACTIVE;
    } else {
      const currentStatus = existingProduct ? resolveProductStatus(existingProduct) : null;
      next.status = currentStatus === PRODUCT_STATUS.DRAFT ? PRODUCT_STATUS.DRAFT : PRODUCT_STATUS.ARCHIVED;
    }
  } else if (!existingProduct) {
    next.status = PRODUCT_STATUS.ACTIVE;
    next.isActive = true;
  }
  return next;
};

// Fields every product list/detail response is built from.
const computedFields = {
  finalPrice: {
    $round: [{ $multiply: ['$price', { $subtract: [1, { $divide: ['$discountPercent', 100] }] }] }, 2],
  },
  totalStock: { $sum: '$variants.stock' },
};

// The category filter accepts a parent slug (e.g. "shoes") and includes its children.
const resolveCategoryIds = async (slug) => {
  const category = await Category.findOne({ slug, isActive: true }).lean();
  if (!category) return [];
  const children = await Category.find({ parent: category._id, isActive: true }).select('_id').lean();
  return [category._id, ...children.map((c) => c._id)];
};

const SORTS = {
  newest: { createdAt: -1 },
  discount: { discountPercent: -1 },
  popular: { soldCount: -1, ratingAverage: -1 },
  rating: { ratingAverage: -1, ratingCount: -1 },
  price_asc: { finalPrice: 1 },
  price_desc: { finalPrice: -1 },
  name: { name: 1 },
};

// Account wishlists and public listings must expose the same inventory fields.
export const sanitizePublicProduct = (p) => {
  const clean = { ...p };
  delete clean.costPrice;
  delete clean.createdBy;
  const variantHasStock = Array.isArray(clean.variants)
    ? clean.variants.some((v) => (v.stock !== undefined ? v.stock > 0 : Boolean(v.inStock)))
    : false;
  const inStock = (clean.totalStock ?? 0) > 0 || Boolean(clean.inStock) || variantHasStock;
  clean.inStock = inStock;
  if (clean.finalPrice === undefined && typeof clean.price === 'number') {
    clean.finalPrice = Math.round(clean.price * (1 - (clean.discountPercent || 0) / 100) * 100) / 100;
  }
  delete clean.totalStock;

  if (Array.isArray(clean.variants)) {
    clean.variants = clean.variants.map((v) => {
      const vObj = typeof v?.toObject === 'function' ? v.toObject() : { ...v };
      const variantInStock = vObj.stock !== undefined ? vObj.stock > 0 : Boolean(vObj.inStock);
      delete vObj.stock;
      delete vObj.sku;
      return {
        ...vObj,
        inStock: variantInStock,
      };
    });
  }

  return {
    ...clean,
    isNew: Date.now() - new Date(clean.createdAt).getTime() < NEW_PRODUCT_DAYS * 86400000,
    onSale: clean.discountPercent > 0,
  };
};

/**
 * Storefront listing with search, filters, sorting and pagination.
 * One aggregation does the filtering and counting, so page and total stay consistent.
 */
export const listProducts = async (q) => {
  const match = { ...PUBLIC_ACTIVE_FILTER };
  const textSearch = Boolean(q.q);
  // A hyphen is a token boundary in text search. Separate the two shirt departments.
  if (textSearch) {
    const term = q.q.toLowerCase();
    const search = term === 't-shirt' ? '"t-shirt"' : term === 'shirt' ? 'shirt -"t-shirt"' : q.q;
    match.$text = { $search: search };
  }
  if (q.ids) match._id = { $in: q.ids.map((id) => new mongoose.Types.ObjectId(id)) };

  if (q.category) {
    const ids = await resolveCategoryIds(q.category);
    match.category = { $in: ids };
  }
  if (q.audience) match.audience = { $in: [q.audience, 'unisex'] };
  if (q.brand?.length) match.brand = { $in: q.brand };
  if (q.featured) match.isFeatured = true;
  if (q.trending) match.isTrending = true;
  // Size, colour and availability must describe the same purchasable option.
  const variant = {};
  if (q.size?.length) variant.size = { $in: q.size };
  if (q.color?.length) variant['color.name'] = { $in: q.color };
  if (q.inStock) variant.stock = { $gt: 0 };
  if (Object.keys(variant).length) match.variants = { $elemMatch: variant };
  if (q.onSale) match.discountPercent = { $gt: 0 };
  // Apply tiers before pagination to include markdowns beyond the initial result page.
  if (q.saleTier === 'major') match.discountPercent = { $gte: 30 };
  if (q.saleTier === 'medium') match.discountPercent = { $gte: 20, $lt: 30 };
  if (q.minRating) match.ratingAverage = { $gte: q.minRating };

  const afterCompute = {};
  if (q.minPrice !== undefined || q.maxPrice !== undefined) {
    afterCompute.finalPrice = {};
    if (q.minPrice !== undefined) afterCompute.finalPrice.$gte = q.minPrice;
    if (q.maxPrice !== undefined) afterCompute.finalPrice.$lte = q.maxPrice;
  }

  const sort = textSearch && !q.sort ? { score: { $meta: 'textScore' } } : SORTS[q.sort || 'popular'];
  // A stable tie-breaker prevents products with equal sort values from moving between pages.
  const stableSort = { ...sort, _id: 1 };
  const skip = (q.page - 1) * q.limit;

  const [result] = await Product.aggregate([
    { $match: match },
    ...(textSearch ? [{ $addFields: { score: { $meta: 'textScore' } } }] : []),
    { $addFields: computedFields },
    ...(Object.keys(afterCompute).length ? [{ $match: afterCompute }] : []),
    {
      $facet: {
        items: [
          { $sort: stableSort },
          { $skip: skip },
          { $limit: q.limit },
          { $lookup: { from: 'categories', localField: 'category', foreignField: '_id', as: 'category' } },
          { $unwind: { path: '$category', preserveNullAndEmptyArrays: true } },
          { $project: { 'category.image': 0, 'category.__v': 0, description: 0, costPrice: 0, createdBy: 0, __v: 0, score: 0 } },
        ],
        total: [{ $count: 'n' }],
      },
    },
  ]);

  const total = result.total[0]?.n || 0;
  return {
    items: result.items.map(sanitizePublicProduct),
    meta: { page: q.page, limit: q.limit, total, pages: Math.ceil(total / q.limit) },
  };
};

// Data for the filter sidebar: brands, sizes, colours and the price range of what is for sale.
export const getFacets = async ({ category, audience } = {}) => {
  const match = { ...PUBLIC_ACTIVE_FILTER };
  if (category) match.category = { $in: await resolveCategoryIds(category) };
  if (audience) match.audience = { $in: [audience, 'unisex'] };

  const [facets] = await Product.aggregate([
    { $match: match },
    { $addFields: computedFields },
    {
      $facet: {
        brands: [
          { $match: { brand: { $nin: [null, ''] } } },
          { $group: { _id: '$brand', count: { $sum: 1 } } },
          { $sort: { count: -1, _id: 1 } },
        ],
        sizes: [{ $unwind: '$variants' }, { $group: { _id: '$variants.size' } }],
        colors: [
          { $unwind: '$variants' },
          { $group: { _id: '$variants.color.name', hex: { $first: '$variants.color.hex' } } },
          { $sort: { _id: 1 } },
        ],
        price: [{ $group: { _id: null, min: { $min: '$finalPrice' }, max: { $max: '$finalPrice' } } }],
      },
    },
  ]);

  return {
    brands: facets.brands.map((b) => ({ name: b._id, count: b.count })),
    sizes: facets.sizes.map((s) => s._id),
    colors: facets.colors.map((c) => ({ name: c._id, hex: c.hex })),
    price: { min: Math.floor(facets.price[0]?.min ?? 0), max: Math.ceil(facets.price[0]?.max ?? 0) },
  };
};

export const getProductBySlug = async (slug) => {
  const product = await Product.findOne({ slug, ...PUBLIC_ACTIVE_FILTER })
    .populate('category', 'name slug parent')
    .select('-costPrice -createdBy')
    .lean({ virtuals: true });
  if (!product) throw ApiError.notFound('Product not found');
  return sanitizePublicProduct(product);
};

export const getRelated = async (slug, limit = 4) => {
  const product = await Product.findOne({ slug, ...PUBLIC_ACTIVE_FILTER }).select('category audience').lean();
  if (!product) return [];
  const items = await Product.find({
    ...PUBLIC_ACTIVE_FILTER,
    category: product.category,
    _id: { $ne: product._id },
  })
    .sort({ soldCount: -1 })
    .limit(limit)
    .select('-costPrice -description -createdBy')
    .populate('category', 'name slug')
    .lean({ virtuals: true });
  return items.map(sanitizePublicProduct);
};

// ---- Admin / staff ----------------------------------------------------------------------

const withComputedProductFields = (p) => {
  const totalStock = Array.isArray(p.variants)
    ? p.variants.reduce((sum, v) => sum + (v.stock || 0), 0)
    : 0;
  const finalPrice = Math.round((p.price || 0) * (1 - (p.discountPercent || 0) / 100) * 100) / 100;
  const isLowStock = totalStock <= (p.lowStockThreshold ?? 5);
  const status = resolveProductStatus(p);
  return { ...p, status, isActive: status === PRODUCT_STATUS.ACTIVE, totalStock, finalPrice, isLowStock };
};

export const adminListProducts = async (q) => {
  const filter = {};
  const andClauses = [];
  if (q.q) {
    andClauses.push({
      $or: [{ name: new RegExp(escapeRegex(q.q), 'i') }, { 'variants.sku': new RegExp(escapeRegex(q.q), 'i') }],
    });
  }
  if (q.category) filter.category = q.category;
  if (q.status === PRODUCT_STATUS.DRAFT) {
    filter.status = PRODUCT_STATUS.DRAFT;
  } else if (q.status === PRODUCT_STATUS.ARCHIVED) {
    andClauses.push({
      $or: [{ status: PRODUCT_STATUS.ARCHIVED }, { status: { $exists: false }, isActive: false }],
    });
  } else if (q.status === PRODUCT_STATUS.ACTIVE) {
    andClauses.push({
      $or: [{ status: PRODUCT_STATUS.ACTIVE }, { status: { $exists: false }, isActive: true }],
    });
  }
  if (andClauses.length === 1) {
    Object.assign(filter, andClauses[0]);
  } else if (andClauses.length > 1) {
    filter.$and = andClauses;
  }
  if (q.featured) filter.isFeatured = true;
  if (q.trending) filter.isTrending = true;
  if (q.lowStock) {
    filter.$expr = { $lte: [{ $sum: '$variants.stock' }, '$lowStockThreshold'] };
  }

  const [items, total] = await Promise.all([
    Product.find(filter)
      .sort({ createdAt: -1 })
      .skip((q.page - 1) * q.limit)
      .limit(q.limit)
      .populate('category', 'name slug')
      .lean(),
    Product.countDocuments(filter),
  ]);

  return {
    items: items.map(withComputedProductFields),
    meta: { page: q.page, limit: q.limit, total, pages: Math.ceil(total / q.limit) },
  };
};

export const getProductById = async (id) => {
  const product = await Product.findById(id).populate('category', 'name slug').lean();
  if (!product) throw ApiError.notFound('Product not found');
  return withComputedProductFields(product);
};


const assertUniqueSkus = async (variants = [], excludeProductId = null) => {
  const skus = variants.map((v) => v.sku.toUpperCase());
  if (new Set(skus).size !== skus.length) throw ApiError.badRequest('Each variant needs a unique SKU');
  const query = { 'variants.sku': { $in: skus } };
  if (excludeProductId) query._id = { $ne: excludeProductId };
  const conflict = await Product.findOne(query).select('name variants.sku').lean();
  if (conflict) {
    const conflictSku = conflict.variants.find((v) => skus.includes(v.sku.toUpperCase()))?.sku;
    throw ApiError.badRequest(`SKU '${conflictSku}' is already in use by another product`);
  }
};

export const createProduct = async (data, userId) => {
  await assertUniqueSkus(data.variants);
  const category = await Category.exists({ _id: data.category });
  if (!category) throw ApiError.badRequest('Category does not exist');

  const payload = normalizeProductStatusInput(data);
  const product = await Product.create({ ...payload, createdBy: userId });
  await StockMovement.insertMany(
    product.variants.map((v) => ({
      product: product._id,
      variantId: v._id,
      sku: v.sku,
      delta: v.stock,
      stockAfter: v.stock,
      reason: 'initial',
      by: userId,
    })),
  );
  scheduleRagSync();
  return product;
};

export const updateProduct = async (id, data, userId) => {
  const product = await Product.findById(id);
  if (!product) throw ApiError.notFound('Product not found');

  const newVariants = [];
  if (data.variants) {
    await assertUniqueSkus(data.variants, id);
    // Keep the ids of variants that already exist, and preserve existing variants missing from the payload
    const existing = new Map(product.variants.map((v) => [v._id.toString(), v]));
    const updatedIds = new Set();
    const merged = data.variants.map((v) => {
      const vId = v._id ? v._id.toString() : null;
      if (vId && existing.has(vId)) {
        updatedIds.add(vId);
        const old = existing.get(vId);
        return { ...v, stock: old.stock }; // stock is changed through the stock endpoint, so it is always logged
      }
      newVariants.push(v);
      return v;
    });

    for (const [idStr, oldVar] of existing.entries()) {
      if (!updatedIds.has(idStr)) {
        merged.push(oldVar);
      }
    }
    data.variants = merged;
  }

  const normalized = normalizeProductStatusInput(data, product);
  product.set(normalized);
  await product.save();

  if (newVariants.length > 0) {
    const movements = [];
    for (const nv of newVariants) {
      const saved = product.variants.find((v) => v.sku.toUpperCase() === nv.sku.toUpperCase());
      if (saved && (saved.stock || 0) > 0) {
        movements.push({
          product: product._id,
          variantId: saved._id,
          sku: saved.sku,
          delta: saved.stock,
          stockAfter: saved.stock,
          reason: 'initial',
          by: userId,
        });
      }
    }
    if (movements.length > 0) {
      await StockMovement.insertMany(movements);
    }
  }

  scheduleRagSync();
  return product;
};

export const archiveProduct = async (id) => {
  const product = await Product.findByIdAndUpdate(
    id,
    { status: PRODUCT_STATUS.ARCHIVED, isActive: false },
    { returnDocument: 'after' },
  );
  if (!product) throw ApiError.notFound('Product not found');
  scheduleRagSync();
  return product;
};

export const restoreProduct = async (id) => {
  const product = await Product.findByIdAndUpdate(
    id,
    { status: PRODUCT_STATUS.ACTIVE, isActive: true },
    { returnDocument: 'after' },
  );
  if (!product) throw ApiError.notFound('Product not found');
  scheduleRagSync();
  return product;
};

/**
 * Permanently deletes a draft or archived product that is not referenced by any order.
 * Active products must be archived first; products with order history stay archived.
 */
export const deleteProduct = async (id) => {
  const product = await Product.findById(id).lean();
  if (!product) throw ApiError.notFound('Product not found');

  const status = resolveProductStatus(product);
  if (status === PRODUCT_STATUS.ACTIVE) {
    throw ApiError.conflict('Archive this product before deleting it');
  }

  const hasOrderReference = await Order.exists({ 'items.product': id });
  if (hasOrderReference) {
    throw ApiError.conflict('Cannot delete a product that is referenced by existing orders. Keep it archived instead.');
  }

  const deleted = await Product.findOneAndDelete({
    _id: id,
    $or: [
      { status: { $in: [PRODUCT_STATUS.DRAFT, PRODUCT_STATUS.ARCHIVED] } },
      { status: { $exists: false }, isActive: false },
    ],
  }).lean();

  if (!deleted) {
    throw ApiError.conflict('Archive this product before deleting it');
  }

  await Promise.all([
    StockMovement.deleteMany({ product: id }),
    Review.deleteMany({ product: id }),
    Cart.updateMany({ 'items.product': id }, { $pull: { items: { product: id } } }),
    User.updateMany({ wishlist: id }, { $pull: { wishlist: id } }),
  ]);

  scheduleRagSync();
  return {
    _id: deleted._id,
    name: deleted.name,
    slug: deleted.slug,
    status: resolveProductStatus(deleted),
  };
};

/**
 * Changes the stock of one variant and writes it to the ledger.
 * `delta` adds or removes units; `set` fixes the count to an exact number (stock take).
 */
export const adjustStock = async ({ productId, variantId, delta, set, reason, note, userId }) => {
  const product = await Product.findOne({ _id: productId, 'variants._id': variantId });
  if (!product) throw ApiError.notFound('Variant not found');
  const variant = product.variants.id(variantId);

  const change = set !== undefined ? set - variant.stock : delta;
  const updated = await Product.findOneAndUpdate(
    // The guard makes it impossible to go below zero, even with two staff members editing at once.
    { _id: productId, variants: { $elemMatch: { _id: variantId, stock: { $gte: -change } } } },
    { $inc: { 'variants.$.stock': change } },
    { returnDocument: 'after' },
  );
  if (!updated) throw ApiError.badRequest('Stock cannot go below zero');

  const after = updated.variants.id(variantId).stock;
  await StockMovement.create({
    product: productId,
    variantId,
    sku: variant.sku,
    delta: change,
    stockAfter: after,
    reason: reason || (change >= 0 ? 'restock' : 'adjustment'),
    note,
    by: userId,
  });
  scheduleRagSync();
  return updated;
};

export const stockHistory = async (productId, limit = 50) =>
  StockMovement.find({ product: productId })
    .sort({ createdAt: -1 })
    .limit(limit)
    .populate('by', 'name')
    .lean();

// Flat inventory view: one row per variant, for the stock table.
export const inventoryRows = async ({ q, lowOnly, page, limit }) => {
  const match = {};
  if (q) match.$or = [{ name: new RegExp(escapeRegex(q), 'i') }, { 'variants.sku': new RegExp(escapeRegex(q), 'i') }];

  const pipeline = [
    { $match: match },
    { $unwind: '$variants' },
    ...(q ? [{ $match: { $or: [{ name: new RegExp(escapeRegex(q), 'i') }, { 'variants.sku': new RegExp(escapeRegex(q), 'i') }] } }] : []),
    {
      $project: {
        productId: '$_id',
        name: 1,
        slug: 1,
        brand: 1,
        image: { $arrayElemAt: ['$images.url', 0] },
        lowStockThreshold: 1,
        status: { $ifNull: ['$status', { $cond: ['$isActive', PRODUCT_STATUS.ACTIVE, PRODUCT_STATUS.ARCHIVED] }] },
        isActive: 1,
        variantId: '$variants._id',
        sku: '$variants.sku',
        size: '$variants.size',
        color: '$variants.color.name',
        stock: '$variants.stock',
        isLow: { $lte: ['$variants.stock', '$lowStockThreshold'] },
      },
    },
    ...(lowOnly ? [{ $match: { isLow: true } }] : []),
    { $sort: { stock: 1, name: 1 } },
    {
      $facet: {
        items: [{ $skip: (page - 1) * limit }, { $limit: limit }],
        total: [{ $count: 'n' }],
      },
    },
  ];
  const [r] = await Product.aggregate(pipeline);
  const total = r.total[0]?.n || 0;
  return { items: r.items, meta: { page, limit, total, pages: Math.ceil(total / limit) } };
};

export const isObjectId = (v) => mongoose.isValidObjectId(v);
