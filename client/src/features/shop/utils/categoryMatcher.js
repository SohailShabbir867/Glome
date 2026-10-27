/**
 * Category & Audience matching utility (CL-005)
 *
 * Resolves whether a product matches a target category/route slug
 * (e.g. 'all', 'shoes', 'men', 'women', 'accessories', 'clothing').
 * Supports top-level parent category slugs, audience classifications, and leaf category slugs.
 */

const CATEGORY_TREE_SLUGS = {
  shoes: ['shoes', 'sneakers', 'boots', 'loafers', 'footwear'],
  clothing: ['clothing', 'apparel', 'tops', 'outerwear', 'dresses-skirts', 'bottoms', 'trousers', 'jackets'],
  accessories: ['accessories', 'bags', 'watches-eyewear', 'caps-wallets', 'leather', 'wallets', 'caps'],
};

export const matchesCategoryOrAudience = (product, targetCategory, categoriesList = []) => {
  if (!targetCategory || targetCategory === 'all') return true;

  const target = targetCategory.toLowerCase().trim();
  const productCategorySlug = (
    product.category?.slug ||
    product.categorySlug ||
    (typeof product.category === 'string' ? product.category : '') ||
    ''
  ).toLowerCase();
  const productCategoryName = (
    product.category?.name ||
    product.categoryLabel ||
    ''
  ).toLowerCase();
  const audience = (product.audience || '').toLowerCase();

  // 1. Audience matches (for /men, /women, /kids)
  if (target === 'men') {
    return audience === 'men' || audience === 'unisex';
  }
  if (target === 'women') {
    return audience === 'women' || audience === 'unisex';
  }
  if (target === 'kids') {
    return audience === 'kids';
  }

  // 2. Direct slug or name match
  if (productCategorySlug === target || productCategoryName === target) {
    return true;
  }

  // 3. Known Category Tree fallbacks
  if (CATEGORY_TREE_SLUGS[target]?.includes(productCategorySlug)) {
    return true;
  }
  if (CATEGORY_TREE_SLUGS[target]?.some((sub) => productCategoryName.includes(sub))) {
    return true;
  }

  // 4. Dynamic parent resolution from API categories list
  if (Array.isArray(categoriesList) && categoriesList.length > 0) {
    const parentCategory = categoriesList.find(
      (c) => c.slug === target || c.name?.toLowerCase() === target
    );
    if (parentCategory) {
      const childSlugs = new Set(
        categoriesList
          .filter((c) => String(c.parent?._id || c.parent) === String(parentCategory._id))
          .map((c) => c.slug?.toLowerCase())
      );
      if (childSlugs.has(productCategorySlug)) {
        return true;
      }
    }
  }

  return false;
};
