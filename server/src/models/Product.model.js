import mongoose from 'mongoose';
import { slugify } from '../utils/slugify.js';
import { PRODUCT_STATUS, PRODUCT_STATUS_LIST } from '../constants/index.js';

// One product, many variants. Works for shoes (size 42), clothes (size M),
// and one-size items (size "One Size") with the same structure.
const variantSchema = new mongoose.Schema(
  {
    sku: { type: String, required: true, trim: true, uppercase: true },
    size: { type: String, required: true, trim: true }, // "42", "M", "One Size"
    color: {
      name: { type: String, required: true, trim: true }, // "Black"
      hex: { type: String, trim: true }, // "#000000"
    },
    stock: { type: Number, required: true, min: 0, default: 0 },
    priceOverride: { type: Number, min: 0 }, // optional, if a variant costs different
  },
  { _id: true },
);

const imageSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    // A colour may have several angles. Untagged photos are shared across variants.
    color: { type: String, trim: true },
    thumbnail: String,
    publicId: { type: String },
    alt: { type: String, trim: true },
  },
  { _id: false },
);

const productSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 160 },
    slug: { type: String, unique: true, lowercase: true },
    description: { type: String, required: true, trim: true },
    brand: { type: String, trim: true, index: true },

    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      required: true,
      index: true,
    },
    audience: {
      type: String,
      enum: ['men', 'women', 'kids', 'unisex'],
      default: 'unisex',
      index: true,
    },

    price: { type: Number, required: true, min: 0 }, // base (list) price
    costPrice: { type: Number, min: 0 }, // what the store pays; powers profit analytics
    discountPercent: { type: Number, min: 0, max: 90, default: 0 },

    images: {
      type: [imageSchema],
      validate: [(v) => v.length > 0, 'At least one image is required'],
    },
    variants: {
      type: [variantSchema],
      validate: [(v) => v.length > 0, 'At least one variant is required'],
    },
    specifications: { type: Map, of: String }, // { Material: "Cotton", Fit: "Slim" }
    tags: [{ type: String, trim: true, lowercase: true }],

    ratingAverage: { type: Number, default: 0, min: 0, max: 5 },
    ratingCount: { type: Number, default: 0, min: 0 },
    soldCount: { type: Number, default: 0, min: 0 },

    isFeatured: { type: Boolean, default: false },
    isTrending: { type: Boolean, default: false, index: true },
    status: {
      type: String,
      enum: PRODUCT_STATUS_LIST,
      default: PRODUCT_STATUS.ACTIVE,
      index: true,
    },
    isActive: { type: Boolean, default: true },
    lowStockThreshold: { type: Number, default: 5 },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } },
);

// Prices are in the store currency with cents, so round to 2 decimals (not to whole units).
productSchema.virtual('finalPrice').get(function finalPrice() {
  return Math.round(this.price * (1 - this.discountPercent / 100) * 100) / 100;
});

productSchema.virtual('isLowStock').get(function isLowStock() {
  return this.totalStock <= this.lowStockThreshold;
});

productSchema.virtual('totalStock').get(function totalStock() {
  return this.variants.reduce((sum, v) => sum + v.stock, 0);
});

// Keep `status` ('draft' | 'active' | 'archived') and legacy `isActive` boolean in sync.
productSchema.pre('validate', function syncProductStatus() {
  if (!this.status) {
    this.status = this.isActive === false ? PRODUCT_STATUS.ARCHIVED : PRODUCT_STATUS.ACTIVE;
  }

  if (this.isNew) {
    if (this.status === PRODUCT_STATUS.DRAFT || this.status === PRODUCT_STATUS.ARCHIVED) {
      this.isActive = false;
    } else if (this.isActive === false) {
      this.status = PRODUCT_STATUS.ARCHIVED;
    } else {
      this.isActive = true;
    }
    return;
  }

  if (this.isModified('status')) {
    this.isActive = this.status === PRODUCT_STATUS.ACTIVE;
  } else if (this.isModified('isActive')) {
    if (this.isActive) {
      this.status = PRODUCT_STATUS.ACTIVE;
    } else if (this.status !== PRODUCT_STATUS.DRAFT) {
      this.status = PRODUCT_STATUS.ARCHIVED;
    }
  }
});

// The slug is created once and then stays stable, so shared links and SEO never break
// when a product is renamed. A short suffix is added only if the slug is already taken.
productSchema.pre('validate', async function setSlug() {
  if (this.slug) return;
  const base = slugify(this.name);
  const taken = await this.constructor.exists({ slug: base });
  this.slug = taken ? `${base}-${Math.random().toString(36).slice(2, 6)}` : base;
});

// Text search for the search bar, plus indexes for the listing page filters/sorting.
productSchema.index({ name: 'text', brand: 'text', tags: 'text', description: 'text' });
productSchema.index({ isActive: 1, category: 1, price: 1 });
productSchema.index({ isActive: 1, createdAt: -1 });
productSchema.index({ isActive: 1, soldCount: -1 });
productSchema.index({ isActive: 1, ratingAverage: -1 });
productSchema.index({ 'variants.sku': 1 }, { unique: true, sparse: true });

export const Product = mongoose.model('Product', productSchema);
