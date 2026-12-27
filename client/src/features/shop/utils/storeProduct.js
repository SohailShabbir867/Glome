// Keep the base price available. Only a variant override needs the discount applied here.
export const isAvailable = (variant) => variant?.inStock ?? (variant?.stock > 0);
export const selectedPrice = (product, variant) =>
  variant?.priceOverride == null
    ? product.finalPrice ?? product.price
    : Math.round(variant.priceOverride * (1 - (product.discountPercent || 0) / 100) * 100) / 100;

export const matchVariant = (product, color, size) =>
  product?.variants?.find((v) => v.color.name === color && v.size === size && isAvailable(v));

export const firstOption = (product, color) =>
  product?.variants?.find((v) => (!color || v.color.name === color) && isAvailable(v));

// All catalogue surfaces consume the same public API shape, including zero ratings and sold-out variants.
export function storeProduct(raw) {
  const variants = raw.variants || [];
  const colors = new Map(variants.map((v) => [v.color.name, v.color]));
  const category = raw.category;
  return {
    ...raw,
    id: raw._id,
    categorySlug: category?.slug,
    categoryLabel: category?.name,
    price: raw.finalPrice ?? raw.price,
    originalPrice: raw.discountPercent > 0 ? raw.price : null,
    discount: raw.discountPercent > 0 ? '-' + raw.discountPercent + '%' : null,
    rating: raw.ratingAverage ?? 0,
    reviewsCount: raw.ratingCount ?? 0,
    image: raw.images?.[0]?.url,
    secondaryImage: raw.images?.[1]?.url,
    colors: Array.from(colors.values()),
    sizes: [...new Set(variants.map((v) => v.size))],
    variants,
  };
}

// Prefer an available option that satisfies the filters. A sold-out match remains visible but disabled.
export function filteredOption(product, color, sizes = []) {
  const matches = product.variants.filter((variant) =>
    (!color || variant.color.name === color) && (!sizes.length || sizes.includes(variant.size))
  );
  return matches.find(isAvailable) || matches[0];
}

// Stored bags carry the variant ID separately from their product slug.
export function bagLink(line) {
  return line.slug ? productLink(line, { _id: line.variantId }) : '/shop';
}

// A link carries only the public variant ID. Stock and price are always read from the current product.
export function productLink(product, variant) {
  const path = '/product/' + encodeURIComponent(product.slug);
  return variant?._id ? path + '?variant=' + encodeURIComponent(variant._id) : path;
}

// Place matching photos first and keep shared detail shots. Never hover into a different colour.
export function galleryFor(product, color, small = false) {
  const photos = product?.images || [];
  const matching = color ? photos.filter((p) => p.color === color) : [];
  const shared = photos.filter((p) => !p.color);
  const visible = [...matching, ...shared];
  return visible.map((photo) => (small && photo.thumbnail) || photo.url || (typeof photo === 'string' && photo)).filter(Boolean);
}
