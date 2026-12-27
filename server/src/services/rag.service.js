import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';
import { KnowledgeChunk } from '../models/KnowledgeChunk.model.js';
import { Product } from '../models/Product.model.js';
import { Category } from '../models/Category.model.js';
import { Coupon } from '../models/Coupon.model.js';
import { availablePaymentMethods, getSettings } from './settings.service.js';
import { logger } from '../utils/logger.js';

let aiClient = null;
let cachedChunks = [];
let cacheLoaded = false;
let syncInFlight = null;
let lastSyncedAt = null;
let debounceTimer = null;

export const getGeminiClient = () => {
  if (!env.GEMINI_API_KEY) return null;
  if (!aiClient) {
    aiClient = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }
  return aiClient;
};

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// gemini-embedding-001 requires L2 normalization when outputDimensionality < 3072.
export const l2Normalize = (vec) => {
  if (!Array.isArray(vec) || vec.length === 0) return [];
  let sumSq = 0;
  for (let i = 0; i < vec.length; i += 1) sumSq += vec[i] * vec[i];
  const norm = Math.sqrt(sumSq);
  if (!norm || !Number.isFinite(norm)) return vec;
  return vec.map((v) => v / norm);
};

export const cosineSimilarity = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || a.length !== b.length) return 0;
  let dot = 0;
  for (let i = 0; i < a.length; i += 1) dot += a[i] * b[i];
  return dot;
};

export const embedText = async (text, taskType = 'RETRIEVAL_DOCUMENT') => {
  const ai = getGeminiClient();
  if (!ai) throw new Error('GEMINI_API_KEY is not configured');

  const model = env.GEMINI_EMBEDDING_MODEL;
  const outputDimensionality = env.GEMINI_EMBEDDING_DIMS;

  let lastErr;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await ai.models.embedContent({
        model,
        contents: text,
        config: {
          taskType,
          outputDimensionality,
        },
      });
      const values = response?.embeddings?.[0]?.values || response?.embedding?.values;
      if (!Array.isArray(values) || values.length === 0) {
        throw new Error('Gemini returned an empty embedding vector');
      }
      return l2Normalize(values);
    } catch (err) {
      lastErr = err;
      const msg = String(err?.message || '');
      const retryable = /429|quota|rate|503|500|timeout|network|ECONNRESET/i.test(msg);
      if (!retryable || attempt === 2) break;
      await sleep(800 * (attempt + 1));
    }
  }
  throw lastErr;
};

const formatCurrency = (amount, currency = 'USD') => {
  const num = Number(amount || 0).toFixed(2);
  if (currency === 'USD') return `$${num}`;
  return `${currency} ${num}`;
};

const formatProductMetadata = (product) => {
  const variants = Array.isArray(product.variants) ? product.variants : [];
  const inStockVariants = variants.filter((v) => (v.stock || 0) > 0);
  const sizes = Array.from(new Set(inStockVariants.map((v) => v.size).filter(Boolean)));
  const allSizes = Array.from(new Set(variants.map((v) => v.size).filter(Boolean)));
  const colors = Array.from(new Set(variants.map((v) => v.color?.name).filter(Boolean)));
  const finalPrice =
    Math.round((product.price || 0) * (1 - (product.discountPercent || 0) / 100) * 100) / 100;

  return {
    productId: String(product._id),
    slug: product.slug,
    name: product.name,
    brand: product.brand || 'Glome',
    audience: product.audience || 'unisex',
    categoryName: product.category?.name || '',
    categorySlug: product.category?.slug || '',
    price: product.price,
    finalPrice,
    discountPercent: product.discountPercent || 0,
    ratingAverage: product.ratingAverage || 0,
    ratingCount: product.ratingCount || 0,
    soldCount: product.soldCount || 0,
    inStock: inStockVariants.length > 0,
    sizes: sizes.length > 0 ? sizes : allSizes,
    colors,
    image: product.images?.[0]?.url || '',
    route: `/product/${product.slug}`,
  };
};

// Builds normalized semantic documents representing live catalog, coupons, categories, and policies.
export const buildStoreDocuments = async () => {
  const [products, categories, coupons, settings] = await Promise.all([
    Product.find({ isActive: true })
      .populate('category', 'name slug')
      .select('-costPrice -createdBy')
      .lean(),
    Category.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean(),
    Coupon.find({
      isActive: true,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
    })
      .select('code description type value minOrderAmount maxDiscount expiresAt')
      .lean(),
    getSettings(),
  ]);

  const currency = settings?.store?.currency || 'USD';
  const storeName = settings?.store?.name || 'Glome';
  const flatFee = settings?.shipping?.flatFee ?? 5;
  const freeThreshold = settings?.shipping?.freeShippingThreshold ?? 75;
  const docs = [];

  // 1. Product chunks (one focused document per active product for precise retrieval)
  for (const product of products) {
    const meta = formatProductMetadata(product);
    const specs = product.specifications
      ? Object.entries(product.specifications)
          .map(([k, v]) => `${k}: ${v}`)
          .join(', ')
      : '';
    const tags = Array.isArray(product.tags) ? product.tags.join(', ') : '';
    const priceText =
      meta.discountPercent > 0
        ? `${formatCurrency(meta.finalPrice, currency)} (${meta.discountPercent}% off original ${formatCurrency(meta.price, currency)})`
        : formatCurrency(meta.finalPrice, currency);

    const lines = [
      `Product: ${meta.name}`,
      `Brand: ${meta.brand}`,
      `Category: ${meta.categoryName || 'General'} | Audience: ${meta.audience}`,
      `Price: ${priceText}`,
      `Availability: ${meta.inStock ? 'In stock' : 'Currently out of stock'}`,
      meta.sizes.length ? `Available sizes: ${meta.sizes.join(', ')}` : '',
      meta.colors.length ? `Colors: ${meta.colors.join(', ')}` : '',
      meta.ratingCount > 0 ? `Customer rating: ${meta.ratingAverage.toFixed(1)}/5 (${meta.ratingCount} reviews)` : '',
      `Description: ${product.description}`,
      specs ? `Specifications: ${specs}` : '',
      tags ? `Tags: ${tags}` : '',
      `Product page link: /product/${meta.slug}`,
    ].filter(Boolean);

    docs.push({
      docKey: `product:${meta.slug}`,
      sourceType: 'product',
      sourceId: meta.productId,
      title: `${meta.name} by ${meta.brand}`,
      content: lines.join('\n'),
      metadata: meta,
    });
  }

  // 2. Store categories & navigation overview
  if (categories.length > 0) {
    const catList = categories.map((c) => `${c.name} (/shop?category=${c.slug})`).join(', ');
    docs.push({
      docKey: 'category:overview',
      sourceType: 'category',
      title: `${storeName} Store Categories & Collections`,
      content: [
        `${storeName} is an online mall offering shoes, clothing, and accessories for men, women, kids, and unisex styles.`,
        `Available categories: ${catList}.`,
        `Main shopping pages: All Shop (/shop), Men (/men), Women (/women), Shoes (/shoes), Accessories (/accessories), Sale & Deals (/sale).`,
      ].join('\n'),
      metadata: { route: '/shop' },
    });
  }

  // 3. Active promo codes / coupons
  if (coupons.length > 0) {
    const couponLines = coupons.map((c) => {
      const valueStr = c.type === 'percent' ? `${c.value}% off` : `${formatCurrency(c.value, currency)} off`;
      const minStr = c.minOrderAmount > 0 ? ` (minimum order ${formatCurrency(c.minOrderAmount, currency)})` : '';
      return `- Code ${c.code}: ${valueStr}${minStr}${c.description ? ` — ${c.description}` : ''}`;
    });
    docs.push({
      docKey: 'coupon:active',
      sourceType: 'coupon',
      title: 'Active Promo Codes and Discounts',
      content: [
        'Active discount & coupon codes customers can apply at checkout:',
        ...couponLines,
        'Customers can also browse discounted items anytime at /sale.',
      ].join('\n'),
      metadata: { route: '/sale' },
    });
  }

  // Keep the guide aligned with checkout without embedding any account information.
  const methods = availablePaymentMethods(settings).map((method) => ({
    cod: 'Cash on delivery', bank_transfer: 'Bank transfer', card: 'Card via Stripe',
  })[method]);
  // 4. Shipping & Delivery policy
  docs.push({
    docKey: 'policy:shipping',
    sourceType: 'policy',
    title: 'Shipping, Delivery, and Payment Methods',
    content: [
      `Shipping & Delivery at ${storeName}:`,
      `- Standard flat delivery fee: ${formatCurrency(flatFee, currency)}.`,
      `- Free shipping on orders over ${formatCurrency(freeThreshold, currency)}.`,
      '- Delivery time: Orders are confirmed within 1 day and typically arrive in 3 to 6 working days across Pakistan.',
      '- Tracking: Customers receive an email with a tracking number once shipped and can track orders anytime at /track-order (even without signing in if they have their order number and email).',
      settings.store.demo ? 'Demo store. No payment is collected.' : 'Payment methods include ' + methods.join(', ') + '.',
      '- More info: /shipping',
    ].join('\n'),
    metadata: { route: '/shipping' },
  });

  // 5. Returns, Exchanges & Sizing guide
  docs.push({
    docKey: 'policy:returns-sizing',
    sourceType: 'policy',
    title: 'Returns, Exchanges, and Size Guide',
    content: [
      `Returns, Exchanges & Sizing at ${storeName}:`,
      '- Return & exchange window: 14 days from delivery for unworn items with original tags attached.',
      '- Free size exchanges within 14 days.',
      '- How to request a return or exchange: Sign in, open your order under /account/orders, click "Return or exchange", specify the reason or desired size, and our team replies within 1 business day.',
      '- Refunds: Issued to the original payment method once the returned item is received and inspected.',
      '- Sizing advice: Check the size options listed on each product page. If you are between sizes, we recommend choosing the larger size for comfort.',
      '- More info: /returns',
    ].join('\n'),
    metadata: { route: '/returns' },
  });

  // 6. Guest shopping, Account, Order Tracking & Contact guide
  docs.push({
    docKey: 'policy:shopping-help',
    sourceType: 'store',
    title: 'Shopping Guide, Guest Help, Account & Contact Information',
    content: [
      `How to shop and get help at ${storeName}:`,
      '- Browsing & Cart: Visitors can browse all products, filter by category/size/color/price, save items to cart, and chat with the AI Guide without signing in.',
      '- Ordering & Account: Creating a free account (/register) lets customers place orders, track deliveries, save shipping addresses, and request 14-day size exchanges.',
      '- Order Cancellation: Orders can be cancelled from /account/orders before packing begins; after packing starts, reach out via /contact.',
      `- Customer support contact: Email ${settings?.store?.email || 'support@glome.devsohail.tech'}, Phone ${settings?.store?.phone || '+92 300 0000000'}, Location ${settings?.store?.address || 'Lahore, Pakistan'}, or contact form at /contact.`,
      '- FAQs page: /faqs | Track Order: /track-order | Contact Us: /contact.',
    ].join('\n'),
    metadata: { route: '/faqs' },
  });

  return docs;
};

const loadCacheFromDb = async () => {
  const docs = await KnowledgeChunk.find({
    embeddingModel: env.GEMINI_EMBEDDING_MODEL,
    embeddingDims: env.GEMINI_EMBEDDING_DIMS,
  }).lean();
  cachedChunks = docs;
  cacheLoaded = true;
  return cachedChunks;
};

export const syncKnowledgeBase = async ({ force = false } = {}) => {
  if (syncInFlight) return syncInFlight;

  syncInFlight = (async () => {
    const ai = getGeminiClient();
    if (!ai) {
      logger.warn('[RAG] GEMINI_API_KEY not set; skipping vector embedding sync.');
      return { synced: 0, skipped: 0, deleted: 0, total: 0, configured: false };
    }

    const model = env.GEMINI_EMBEDDING_MODEL;
    const dims = env.GEMINI_EMBEDDING_DIMS;

    const desiredDocs = await buildStoreDocuments();
    const existingDocs = await KnowledgeChunk.find({}).select('docKey contentHash embeddingModel embeddingDims').lean();
    const existingMap = new Map(existingDocs.map((d) => [d.docKey, d]));
    const desiredKeys = new Set(desiredDocs.map((d) => d.docKey));

    let synced = 0;
    let skipped = 0;

    for (const doc of desiredDocs) {
      const contentHash = sha256(`${doc.title}\n${doc.content}`);
      const prev = existingMap.get(doc.docKey);
      const isUpToDate =
        !force &&
        prev &&
        prev.contentHash === contentHash &&
        prev.embeddingModel === model &&
        prev.embeddingDims === dims;

      if (isUpToDate) {
        skipped += 1;
        continue;
      }

      try {
        const embedding = await embedText(`${doc.title}\n${doc.content}`, 'RETRIEVAL_DOCUMENT');
        await KnowledgeChunk.updateOne(
          { docKey: doc.docKey },
          {
            $set: {
              sourceType: doc.sourceType,
              sourceId: doc.sourceId || null,
              title: doc.title,
              content: doc.content,
              contentHash,
              metadata: doc.metadata || {},
              embeddingModel: model,
              embeddingDims: embedding.length,
              embedding,
            },
          },
          { upsert: true },
        );
        synced += 1;
        // Polite pacing for Gemini free tier rate limits during initial indexing
        if (synced % 5 === 0) await sleep(200);
      } catch (err) {
        logger.warn(`[RAG] Failed to embed "${doc.docKey}": ${err.message}`);
      }
    }

    // Remove chunks whose products were archived/deleted
    const staleKeys = existingDocs.filter((d) => !desiredKeys.has(d.docKey)).map((d) => d.docKey);
    let deleted = 0;
    if (staleKeys.length > 0) {
      const res = await KnowledgeChunk.deleteMany({ docKey: { $in: staleKeys } });
      deleted = res.deletedCount || 0;
    }

    await loadCacheFromDb();
    lastSyncedAt = new Date();
    logger.info(
      `[RAG] Knowledge base synced (${synced} embedded, ${skipped} unchanged, ${deleted} removed, ${cachedChunks.length} active vectors).`,
    );
    return { synced, skipped, deleted, total: cachedChunks.length, configured: true };
  })().finally(() => {
    syncInFlight = null;
  });

  return syncInFlight;
};

export const scheduleRagSync = () => {
  if (!env.GEMINI_API_KEY || env.NODE_ENV === 'test') return;
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    syncKnowledgeBase().catch((err) => logger.warn(`[RAG] Background sync failed: ${err.message}`));
  }, 5000);
  if (debounceTimer.unref) debounceTimer.unref();
};

const tokenize = (text = '') =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9$\s-]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2);

const lexicalScore = (queryTokens, chunk) => {
  if (queryTokens.length === 0) return 0;
  const hay = `${chunk.title} ${chunk.content}`.toLowerCase();
  let hits = 0;
  for (const token of queryTokens) {
    if (hay.includes(token)) hits += 1;
  }
  return hits / queryTokens.length;
};

export const retrieveContext = async (query, { topK = 6, currentSlug = null } = {}) => {
  if (!cacheLoaded) {
    await loadCacheFromDb();
  }

  // If the vector store is completely empty and Gemini is configured, build it on demand.
  if (cachedChunks.length === 0 && env.GEMINI_API_KEY && !syncInFlight) {
    try {
      await syncKnowledgeBase();
    } catch (err) {
      logger.warn(`[RAG] On-demand sync failed: ${err.message}`);
    }
  }

  // Fallback corpus if DB has no embedded chunks yet
  let pool = cachedChunks;
  let usedVectorSearch = false;
  let queryVector = null;

  if (pool.length === 0) {
    pool = (await buildStoreDocuments()).map((d) => ({ ...d, embedding: [] }));
  } else if (env.GEMINI_API_KEY) {
    try {
      queryVector = await embedText(query, 'RETRIEVAL_QUERY');
      usedVectorSearch = true;
    } catch (err) {
      logger.warn(`[RAG] Query embedding failed, falling back to lexical search: ${err.message}`);
    }
  }

  const queryTokens = tokenize(query);
  const scored = pool.map((chunk) => {
    const vecScore = usedVectorSearch && queryVector ? cosineSimilarity(queryVector, chunk.embedding) : 0;
    const lexScore = lexicalScore(queryTokens, chunk);
    const isCurrentProduct = currentSlug && chunk.docKey === `product:${currentSlug}`;
    const combined =
      (usedVectorSearch ? vecScore * 0.82 + lexScore * 0.18 : lexScore) + (isCurrentProduct ? 0.35 : 0);

    return { chunk, score: combined, vecScore, lexScore };
  });

  scored.sort((a, b) => b.score - a.score);

  const top = scored.slice(0, topK);

  // Ensure relevant policy/coupon context isn't crowded out if query mentions shipping/return/promo/size
  const policyIntent = /ship|deliver|return|exchange|refund|size|sizing|track|order|coupon|promo|code|discount|pay|cash|bank|contact|account|sign|login/i.test(
    query,
  );
  if (policyIntent) {
    const existingKeys = new Set(top.map((t) => t.chunk.docKey));
    const bestNonProduct = scored.find(
      (item) => item.chunk.sourceType !== 'product' && !existingKeys.has(item.chunk.docKey),
    );
    if (bestNonProduct) {
      top.push(bestNonProduct);
    }
  }

  const products = top
    .filter((t) => t.chunk.sourceType === 'product' && t.chunk.metadata?.slug)
    .map((t) => ({
      slug: t.chunk.metadata.slug,
      name: t.chunk.metadata.name,
      brand: t.chunk.metadata.brand,
      audience: t.chunk.metadata.audience,
      categoryName: t.chunk.metadata.categoryName,
      price: t.chunk.metadata.price,
      finalPrice: t.chunk.metadata.finalPrice,
      discountPercent: t.chunk.metadata.discountPercent,
      ratingAverage: t.chunk.metadata.ratingAverage,
      inStock: t.chunk.metadata.inStock,
      sizes: t.chunk.metadata.sizes || [],
      colors: t.chunk.metadata.colors || [],
      image: t.chunk.metadata.image || '',
      score: Number(t.score.toFixed(3)),
    }));

  return {
    chunks: top.map((t) => ({
      docKey: t.chunk.docKey,
      sourceType: t.chunk.sourceType,
      title: t.chunk.title,
      content: t.chunk.content,
      score: Number(t.score.toFixed(3)),
    })),
    products,
    usedVectorSearch,
  };
};

export const getRagStatus = async () => {
  if (!cacheLoaded) {
    try {
      await loadCacheFromDb();
    } catch {
      // ignore if DB not ready
    }
  }
  return {
    configured: Boolean(env.GEMINI_API_KEY),
    ready: cachedChunks.length > 0,
    syncing: Boolean(syncInFlight),
    indexedChunks: cachedChunks.length,
    embeddingModel: env.GEMINI_EMBEDDING_MODEL,
    embeddingDims: env.GEMINI_EMBEDDING_DIMS,
    chatModel: env.GEMINI_CHAT_MODEL,
    lastSyncedAt,
  };
};
