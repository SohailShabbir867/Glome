import { photoFor } from './media.service.js';
import { User } from '../models/User.model.js';
import { Cart } from '../models/Cart.model.js';
import { Product } from '../models/Product.model.js';
import { sanitizePublicProduct } from './product.service.js';
import { ApiError } from '../utils/ApiError.js';

// ---- Profile ----------------------------------------------------------------------
export const updateProfile = async (userId, data) => {
  const user = await User.findByIdAndUpdate(userId, data, { returnDocument: 'after', runValidators: true });
  return user;
};

// ---- Addresses -------------------------------------------------------------------------
const makeSingleDefault = (user, keepId) => {
  user.addresses.forEach((a) => {
    a.isDefault = a._id.equals(keepId);
  });
};

export const addAddress = async (userId, data) => {
  const user = await User.findById(userId);
  if (user.addresses.length >= 8) throw ApiError.badRequest('You can save up to 8 addresses');
  user.addresses.push({ ...data, isDefault: data.isDefault || user.addresses.length === 0 });
  const added = user.addresses[user.addresses.length - 1];
  if (added.isDefault) makeSingleDefault(user, added._id);
  await user.save();
  return user.addresses;
};

export const updateAddress = async (userId, addressId, data) => {
  const user = await User.findById(userId);
  const address = user.addresses.id(addressId);
  if (!address) throw ApiError.notFound('Address not found');
  address.set(data);
  if (data.isDefault) makeSingleDefault(user, address._id);
  await user.save();
  return user.addresses;
};

export const removeAddress = async (userId, addressId) => {
  const user = await User.findById(userId);
  const address = user.addresses.id(addressId);
  if (!address) throw ApiError.notFound('Address not found');
  const wasDefault = address.isDefault;
  address.deleteOne();
  if (wasDefault && user.addresses.length) user.addresses[0].isDefault = true;
  await user.save();
  return user.addresses;
};

// ---- Wishlist ----------------------------------------------------------------------------
const WISHLIST_FIELDS = 'name slug brand price discountPercent images variants ratingAverage ratingCount isActive';

export const getWishlist = async (userId) => {
  const user = await User.findById(userId).populate({ path: 'wishlist', select: WISHLIST_FIELDS });
  // Expose availability without warehouse quantities or private SKU identifiers.
  return user.wishlist.filter((p) => p?.isActive).map((p) => sanitizePublicProduct(p.toObject({ virtuals: false })));
};

export const toggleWishlist = async (userId, productId) => {
  const exists = await Product.exists({ _id: productId, isActive: true });
  if (!exists) throw ApiError.notFound('Product not found');

  const user = await User.findById(userId).select('wishlist');
  const has = user.wishlist.some((id) => id.equals(productId));
  await User.updateOne(
    { _id: userId },
    has ? { $pull: { wishlist: productId } } : { $addToSet: { wishlist: productId } },
  );
  return { wishlisted: !has };
};

export const wishlistIds = async (userId) => {
  const user = await User.findById(userId).select('wishlist');
  return user.wishlist.map(String);
};

// ---- Server-side cart -----------------------------------------------------------------------
// Prices and stock are always read fresh from the products, never stored in the cart.
const hydrateCart = async (cart) => {
  if (!cart) return [];
  const products = await Product.find({ _id: { $in: cart.items.map((i) => i.product) } });
  const byId = new Map(products.map((p) => [p._id.toString(), p]));

  return cart.items
    .map((item) => {
      const product = byId.get(item.product.toString());
      const variant = product?.variants.id(item.variantId);
      if (!product || !product.isActive || !variant) return null;
      const unit =
        Math.round((variant.priceOverride ?? product.price) * (1 - product.discountPercent / 100) * 100) / 100;
      return {
        productId: product._id,
        variantId: variant._id,
        name: product.name,
        slug: product.slug,
        brand: product.brand,
        image: photoFor(product.images, variant.color.name),
        size: variant.size,
        color: variant.color.name,
        colorHex: variant.color.hex,
        price: unit,
        originalPrice: variant.priceOverride ?? product.price,
        stock: variant.stock,
        quantity: Math.min(item.quantity, Math.max(variant.stock, 1)),
      };
    })
    .filter(Boolean);
};

export const getCart = async (userId) => hydrateCart(await Cart.findOne({ user: userId }));

// The browser sends its whole cart; the server stores it (replace, not merge).
export const saveCart = async (userId, items) => {
  const cart = await Cart.findOneAndUpdate(
    { user: userId },
    { $set: { items }, $unset: { abandonedEmailSentAt: 1 } },
    { upsert: true, returnDocument: 'after' },
  );
  return hydrateCart(cart);
};

// Used right after login: guest bag + saved bag become one bag.
export const mergeCart = async (userId, guestItems) => {
  const existing = await Cart.findOne({ user: userId });
  const merged = new Map();
  for (const i of existing?.items || []) {
    merged.set(`${i.product}:${i.variantId}`, { product: i.product, variantId: i.variantId, quantity: i.quantity });
  }
  for (const i of guestItems) {
    const key = `${i.product}:${i.variantId}`;
    const prev = merged.get(key);
    merged.set(key, { ...i, quantity: Math.min(20, (prev?.quantity || 0) + i.quantity) });
  }
  return saveCart(userId, [...merged.values()]);
};
