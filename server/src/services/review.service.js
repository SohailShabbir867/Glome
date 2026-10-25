import mongoose from 'mongoose';
import { Review } from '../models/Review.model.js';
import { Product } from '../models/Product.model.js';
import { Order } from '../models/Order.model.js';
import { ORDER_STATUS } from '../constants/orderStatus.js';
import { ApiError } from '../utils/ApiError.js';

const recalc = async (productId) => {
  const [agg] = await Review.aggregate([
    { $match: { product: new mongoose.Types.ObjectId(productId), isApproved: true } },
    { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await Product.updateOne(
    { _id: productId },
    { ratingAverage: agg ? Math.round(agg.avg * 10) / 10 : 0, ratingCount: agg?.count || 0 },
  );
};

export const listReviews = async (slug, { page = 1, limit = 8 } = {}) => {
  const product = await Product.findOne({ slug }).select('_id ratingAverage ratingCount');
  if (!product) throw ApiError.notFound('Product not found');

  const match = { product: product._id, isApproved: true };
  const [items, distribution] = await Promise.all([
    Review.find(match)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('user', 'name')
      .lean(),
    Review.aggregate([{ $match: match }, { $group: { _id: '$rating', count: { $sum: 1 } } }]),
  ]);

  const dist = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  distribution.forEach((d) => {
    dist[d._id] = d.count;
  });

  return {
    items: items.map((r) => ({
      _id: r._id,
      rating: r.rating,
      title: r.title,
      body: r.body,
      verifiedPurchase: r.verifiedPurchase,
      createdAt: r.createdAt,
      // First name and last initial only: enough to feel real, not enough to expose anyone.
      author: shortName(r.user?.name),
    })),
    summary: { average: product.ratingAverage, count: product.ratingCount, distribution: dist },
    meta: { page, limit, total: product.ratingCount, pages: Math.ceil(product.ratingCount / limit) },
  };
};

const shortName = (name = 'Customer') => {
  const [first, ...rest] = name.split(' ');
  return rest.length ? `${first} ${rest[rest.length - 1][0]}.` : first;
};

export const createReview = async (user, slug, { rating, title, body }) => {
  const product = await Product.findOne({ slug, isActive: true }).select('_id');
  if (!product) throw ApiError.notFound('Product not found');

  const bought = await Order.exists({
    user: user._id,
    status: ORDER_STATUS.DELIVERED,
    'items.product': product._id,
  });
  if (!bought) {
    throw ApiError.forbidden('You can only review products that you have purchased and received');
  }

  try {
    const review = await Review.create({
      product: product._id,
      user: user._id,
      rating,
      title,
      body,
      verifiedPurchase: true,
    });
    await recalc(product._id);
    return review;
  } catch (err) {
    if (err.code === 11000) throw ApiError.conflict('You have already reviewed this product');
    throw err;
  }
};

export const deleteReview = async (id) => {
  const review = await Review.findByIdAndDelete(id);
  if (!review) throw ApiError.notFound('Review not found');
  await recalc(review.product);
};

export const listForModeration = async ({ page, limit }) => {
  const [items, total] = await Promise.all([
    Review.find()
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('user', 'name email')
      .populate('product', 'name slug')
      .lean(),
    Review.countDocuments(),
  ]);
  return { items, meta: { page, limit, total, pages: Math.ceil(total / limit) } };
};
