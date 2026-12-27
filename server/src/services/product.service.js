import mongoose from 'mongoose';
import { Product } from '../models/Product.model.js';
import { Category } from '../models/Category.model.js';
import { StockMovement } from '../models/StockMovement.model.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/escapeRegex.js';
import { scheduleRagSync } from './rag.service.js';

const NEW_PRODUCT_DAYS = 30;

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
  const match = { isActive: true };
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
  const match = { isActive: true };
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
  const product = await Product.findOne({ slug, isActive: true })
    .populate('category', 'name slug parent')
    .select('-costPrice -createdBy')
    .lean({ virtuals: true });
  if (!product) throw ApiError.notFound('Product not found');
  return sanitizePublicProduct(product);
};

export const getRelated = async (slug, limit = 4) => {
  const product = await Product.findOne({ slug }).select('category audience').lean();
  if (!product) return [];
  const items = await Product.find({
    isActive: true,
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
  return { ...p, totalStock, finalPrice, isLowStock };
};

export const adminListProducts = async (q) => {
  const filter = {};
  if (q.q) filter.$or = [{ name: new RegExp(escapeRegex(q.q), 'i') }, { 'variants.sku': new RegExp(escapeRegex(q.q), 'i') }];
  if (q.category) filter.category = q.category;
  if (q.status === 'active') filter.isActive = true;
  if (q.status === 'archived') filter.isActive = false;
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

  const product = await Product.create({ ...data, createdBy: userId });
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

  product.set(data);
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
  const product = await Product.findByIdAndUpdate(id, { isActive: false }, { returnDocument: 'after' });
  if (!product) throw ApiError.notFound('Product not found');
  scheduleRagSync();
  return product;
};

export const restoreProduct = async (id) => {
  const product = await Product.findByIdAndUpdate(id, { isActive: true }, { returnDocument: 'after' });
  if (!product) throw ApiError.notFound('Product not found');
  scheduleRagSync();
  return product;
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
