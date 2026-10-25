import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Coupon } from '../models/Coupon.model.js';
import { ApiError } from '../utils/ApiError.js';

const round2 = (n) => Math.round(n * 100) / 100;

/**
 * Checks a coupon against a cart subtotal and returns the discount.
 * Throws a plain-language ApiError when the code cannot be used,
 * so the checkout can show the reason as-is.
 */
export const evaluateCoupon = async (rawCode, { userId, subtotal }) => {
  const code = String(rawCode || '').trim().toUpperCase();
  if (!code) throw ApiError.badRequest('Enter a coupon code');

  const coupon = await Coupon.findOne({ code });
  if (!coupon || !coupon.isActive) throw ApiError.badRequest('This code is not valid');

  const now = new Date();
  if (coupon.startsAt && coupon.startsAt > now) throw ApiError.badRequest('This code is not active yet');
  if (coupon.expiresAt && coupon.expiresAt < now) throw ApiError.badRequest('This code has expired');
  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) {
    throw ApiError.badRequest('This code has reached its usage limit');
  }
  if (userId) {
    const used = coupon.usedBy.filter((u) => u.user?.toString() === userId.toString()).length;
    if (used >= coupon.perUserLimit) throw ApiError.badRequest('You have already used this code');
  }
  if (subtotal < coupon.minOrderAmount) {
    throw ApiError.badRequest(`Spend at least ${coupon.minOrderAmount} to use this code`);
  }

  let discount =
    coupon.type === 'percent' ? (subtotal * coupon.value) / 100 : Math.min(coupon.value, subtotal);
  if (coupon.type === 'percent' && coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);

  return { coupon, discount: round2(Math.min(discount, subtotal)) };
};

/**
 * Records one use of the coupon. Both total usageLimit and perUserLimit are checked
 * atomically inside the update condition so simultaneous checkouts cannot bypass limits.
 */
export const redeemCoupon = async (couponId, userId) => {
  const query = {
    _id: couponId,
    $and: [
      {
        $or: [
          { usageLimit: null },
          { usageLimit: { $exists: false } },
          { $expr: { $lt: ['$usedCount', '$usageLimit'] } },
        ],
      },
    ],
  };

  if (userId) {
    const userObjectId = new mongoose.Types.ObjectId(userId);
    query.$and.push({
      $expr: {
        $or: [
          { $eq: [{ $ifNull: ['$perUserLimit', null] }, null] },
          {
            $lt: [
              {
                $size: {
                  $filter: {
                    input: { $ifNull: ['$usedBy', []] },
                    as: 'u',
                    cond: { $eq: ['$$u.user', userObjectId] },
                  },
                },
              },
              '$perUserLimit',
            ],
          },
        ],
      },
    });
  }

  const updated = await Coupon.findOneAndUpdate(
    query,
    { $inc: { usedCount: 1 }, $push: { usedBy: { user: userId, at: new Date() } } },
    { returnDocument: 'after' },
  );
  if (!updated) throw ApiError.conflict('This code has reached its usage limit or has already been used');
  return updated;
};

export const releaseCoupon = async (couponId, userId) => {
  const coupon = await Coupon.findById(couponId);
  if (!coupon) return;

  const entry = [...coupon.usedBy].reverse().find((u) => u.user?.toString() === userId.toString());
  if (entry) {
    await Coupon.updateOne(
      { _id: couponId, usedCount: { $gt: 0 } },
      {
        $inc: { usedCount: -1 },
        $pull: { usedBy: { user: userId, at: entry.at } },
      },
    );
  } else {
    await Coupon.updateOne(
      { _id: couponId, usedCount: { $gt: 0 } },
      { $inc: { usedCount: -1 } },
    );
  }
};

// ---- Owner CRUD ---------------------------------------------------------------------
export const listCoupons = () => Coupon.find().sort({ createdAt: -1 }).select('-usedBy').lean();

export const createCoupon = async (data, userId) => {
  try {
    return await Coupon.create({ ...data, createdBy: userId });
  } catch (err) {
    if (err.code === 11000) throw ApiError.conflict('A coupon with this code already exists');
    throw err;
  }
};

export const updateCoupon = async (id, data) => {
  const existing = await Coupon.findById(id);
  if (!existing) throw ApiError.notFound('Coupon not found');

  const finalType = data.type || existing.type;
  const finalValue = data.value !== undefined ? data.value : existing.value;
  if (finalType === 'percent' && finalValue > 100) {
    throw ApiError.badRequest('A percentage cannot be more than 100');
  }

  const finalStartsAt = data.startsAt !== undefined ? data.startsAt : existing.startsAt;
  const finalExpiresAt = data.expiresAt !== undefined ? data.expiresAt : existing.expiresAt;
  if (finalStartsAt && finalExpiresAt && new Date(finalStartsAt) >= new Date(finalExpiresAt)) {
    throw ApiError.badRequest('Expiration date must be after start date');
  }

  const coupon = await Coupon.findByIdAndUpdate(id, data, { returnDocument: 'after', runValidators: true }).select('-usedBy');
  return coupon;
};

export const deleteCoupon = async (id) => {
  const coupon = await Coupon.findByIdAndDelete(id);
  if (!coupon) throw ApiError.notFound('Coupon not found');
};

// Creates a one-off personal coupon for automations (win-back, abandoned cart, welcome).
export const createPersonalCoupon = async ({ prefix, percent, days, userId }) => {
  const code = `${prefix}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  return Coupon.create({
    code,
    description: `Automated ${prefix.toLowerCase()} offer`,
    type: 'percent',
    value: percent,
    usageLimit: 1,
    perUserLimit: 1,
    expiresAt: new Date(Date.now() + days * 86400000),
    isActive: true,
    usedBy: [],
    createdBy: userId,
  });
};
