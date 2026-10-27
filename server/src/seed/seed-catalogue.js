import { readFileSync } from 'node:fs';
import { Category } from '../models/Category.model.js';
import { Product } from '../models/Product.model.js';
import { User } from '../models/User.model.js';
import { ROLES } from '../constants/roles.js';
import { logger } from '../utils/logger.js';
import { connectDB, disconnectDB } from '../config/db.js';

const CATEGORY_TREE = {
  Shoes: ['Sneakers', 'Boots', 'Loafers'],
  Clothing: ['Tops', 'Outerwear', 'Dresses & Skirts', 'Bottoms'],
  Accessories: ['Bags', 'Watches & Eyewear', 'Caps & Wallets'],
};

const subCategoryOf = (name) => {
  const n = name.toLowerCase();
  if (/boots/.test(n)) return 'Boots';
  if (/loafers/.test(n)) return 'Loafers';
  if (/sneakers|tennis|trail shoes/.test(n)) return 'Sneakers';
  if (/jacket|bomber|coat/.test(n)) return 'Outerwear';
  if (/dress|skirt/.test(n)) return 'Dresses & Skirts';
  if (/trousers|pants/.test(n)) return 'Bottoms';
  if (/handbag|backpack|bag/.test(n)) return 'Bags';
  if (/watch|sunglasses/.test(n)) return 'Watches & Eyewear';
  if (/cap|wallet/.test(n)) return 'Caps & Wallets';
  return 'Tops';
};

const audienceOf = (p) => {
  if (p.category === 'men') return 'men';
  if (p.category === 'women') return 'women';
  if (p.category === 'kids') return 'kids';
  if (/handbag|dress|skirt/i.test(p.name)) return 'women';
  if (/wallet/i.test(p.name)) return 'men';
  return 'unisex';
};

const hex = (s) => (/^#[0-9a-f]{6}$/i.test(s) ? s : '#14211d');
const code = (s) => String(s).replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toUpperCase();

/**
 * Ensures baseline Category hierarchy exists.
 */
export const seedCategoriesIfMissing = async () => {
  const map = new Map();
  let order = 0;
  for (const [parentName, kids] of Object.entries(CATEGORY_TREE)) {
    let parent = await Category.findOne({ name: parentName });
    if (!parent) {
      parent = await Category.create({
        name: parentName,
        sortOrder: order++,
        description: `${parentName} for everyday lifestyle`,
      });
    }
    map.set(parentName, parent);
    for (const kid of kids) {
      let kidCategory = await Category.findOne({ name: kid });
      if (!kidCategory) {
        kidCategory = await Category.create({
          name: kid,
          parent: parent._id,
          sortOrder: order++,
        });
      }
      map.set(kid, kidCategory);
    }
  }
  return map;
};

/**
 * Seeds the 24 baseline catalog products idempotently if no products exist.
 */
export const seedCatalogue = async ({ force = false, log = logger } = {}) => {
  const count = await Product.countDocuments();
  if (count > 0 && !force) {
    return { seeded: false, count };
  }

  const categoryMap = await seedCategoriesIfMissing();

  const superAdmin = await User.findOne({ role: ROLES.SUPER_ADMIN }).select('_id');
  const adminId = superAdmin?._id;

  const catalogUrl = new URL('./catalog.json', import.meta.url);
  const rawData = readFileSync(catalogUrl, 'utf8');
  const catalog = JSON.parse(rawData);

  const docs = catalog.map((p, idx) => {
    const sub = subCategoryOf(p.name);
    const categoryDoc = categoryMap.get(sub) || categoryMap.get('Tops');
    const discountPercent =
      p.salePrice && p.salePrice < p.price
        ? Math.round((1 - p.salePrice / p.price) * 100)
        : p.discountPercent || 0;

    const sizes = Array.isArray(p.sizes) && p.sizes.length > 0 ? p.sizes : ['Standard'];
    const colors = Array.isArray(p.colors) && p.colors.length > 0 ? p.colors : [{ name: 'Default', hex: '#14211d' }];

    const variants = [];
    for (const size of sizes) {
      for (const color of colors) {
        const colorName = typeof color === 'string' ? color : color?.name || 'Default';
        const colorHex = typeof color === 'string' ? '#14211d' : hex(color?.hex);
        variants.push({
          sku: `GL${String(idx + 1).padStart(2, '0')}-${code(size)}${String(size).replace(/\D/g, '') || '0'}-${code(colorName)}`,
          size: String(size),
          color: { name: colorName, hex: colorHex },
          stock: 25, // Active purchasable stock for live checkout
        });
      }
    }

    return {
      name: p.name,
      slug: p.slug,
      description: p.description,
      brand: p.brand || 'Glome',
      category: categoryDoc._id,
      audience: audienceOf(p),
      price: p.price,
      costPrice: p.costPrice || Math.round(p.price * 0.45 * 100) / 100,
      discountPercent,
      images: [
        { url: p.image, alt: p.name },
        ...(p.secondaryImage ? [{ url: p.secondaryImage, alt: `${p.name} detail` }] : []),
      ],
      variants,
      specifications: p.features ? Object.fromEntries(p.features.map((f, i) => [`Feature ${i + 1}`, f])) : {},
      tags: [p.category, sub.toLowerCase(), p.brand?.toLowerCase()].filter(Boolean),
      isFeatured: Boolean(p.isBestSeller || p.isFeatured),
      isTrending: Boolean(p.isTrending || p.isBestSeller || idx < 6 || idx % 4 === 0),
      ratingAverage: p.rating || 4.8,
      ratingCount: p.reviewsCount || 85,
      soldCount: p.soldCount || 120,
      isActive: true,
      lowStockThreshold: 5,
      createdBy: adminId || undefined,
    };
  });

  const operations = docs.map((doc) => ({
    updateOne: {
      filter: { slug: doc.slug },
      update: { $set: doc },
      upsert: true,
    },
  }));

  const res = await Product.bulkWrite(operations);
  const totalCount = await Product.countDocuments();
  log.info(`[Catalogue] Successfully processed catalogue (${res.upsertedCount} inserted, ${res.modifiedCount} updated). Total products: ${totalCount}`);
  return { seeded: true, count: totalCount };
};

// Direct CLI execution support
if (process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('seed-catalogue.js')) {
  (async () => {
    try {
      await connectDB();
      const force = process.argv.includes('--force');
      const res = await seedCatalogue({ force });
      logger.info(`Done: ${res.count} products present in database (newly seeded: ${res.seeded}).`);
      await disconnectDB();
      process.exit(0);
    } catch (err) {
      logger.error('Failed to seed catalogue:', err);
      await disconnectDB().catch(() => {});
      process.exit(1);
    }
  })();
}
