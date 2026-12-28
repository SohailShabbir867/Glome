import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, Eye, ShoppingBag, Star } from 'lucide-react';
import { galleryFor, filteredOption, isAvailable, productLink, selectedPrice } from '../utils/storeProduct';
import { useWishlist } from '@/features/shop/hooks';
import { imageUrl, money } from '@/lib/format';
import TiltCard3D from '@/components/motion/TiltCard3D';

export default function ProductCard({ product, onQuickView, onQuickAdd, preferredColor, preferredSizes }) {
  const prodId = product._id || product.id;
  const { has: hasWishlist, toggle: toggleWishlistAction } = useWishlist();
  const isWishlisted = hasWishlist(prodId);
  const handleQuickAction = onQuickView || onQuickAdd;

  // Preserve the selected filters in the card price, Quick View and product link.
  const [swatch, setSwatch] = useState('');
  const [isHovered, setIsHovered] = useState(false);
  const [failedImages, setFailedImages] = useState([]);
  const option = filteredOption(product, swatch || preferredColor, preferredSizes)
    || (swatch && filteredOption(product, swatch));
  const selectedColor = option?.color.name;
  const available = isAvailable(option);
  const preview = () => handleQuickAction({ ...product, previewVariant: option?._id });

  const handleToggleWishlist = (e) => {
    e.stopPropagation();
    toggleWishlistAction(prodId);
  };

  // Preserve a real product picture if the alternate photo cannot load.
  // Request only thumbnail files for the current swatch, including when a shop filter changes.
  const pictures = galleryFor(product, selectedColor, true).map(imageUrl);
  const displayImage = (isHovered ? pictures.reverse() : pictures).find((url) => !failedImages.includes(url));

  const productUrl = productLink(product, option);

  return (
    <TiltCard3D
      layout
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.35 }}
      maxTilt={6}
      scaleOnHover={1.018}
      glareColor="rgba(255, 171, 105, 0.16)"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      className="group relative flex h-full min-w-0 flex-col justify-between rounded-2xl bg-white p-2.5 sm:p-4 border border-[#e4ded3]/90 shadow-2xs hover:shadow-2xl hover:shadow-[#0b3b2c]/12 hover:border-[#012d1d]/25 transition-all duration-300"
    >
      <div>
        {/* Image Container */}
        <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[#f8f7f5]">
          <Link to={productUrl} className="block h-full w-full">
            {!displayImage ? (
              <span className="grid size-full place-content-center text-xs text-ink-muted">Photo unavailable</span>
            ) : (
              <img src={displayImage} alt={[product.name, selectedColor].filter(Boolean).join(' — ')} loading="lazy" decoding="async" onError={() => setFailedImages((failed) => [...failed, displayImage])}
                className="size-full object-cover transition-transform duration-700 motion-safe:group-hover:scale-105" />
            )}
          </Link>

          {/* Badges on Top Left */}
          <div className="absolute top-2.5 left-2.5 flex flex-col gap-1.5 z-10">
            {!available ? <span className="rounded-full bg-forest px-2 py-1 text-[10px] text-white">Sold out</span> : product.discount && (
              <span className="rounded-full bg-[#cf7a3a] px-2.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-white shadow-xs">
                {product.discount}
              </span>
            )}
            {product.badge && product.badge !== 'SALE' && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-white shadow-xs ${
                  product.badgeType === 'caramel'
                    ? 'bg-[#cf7a3a]'
                    : product.badge === 'HOT'
                      ? 'bg-rose-500'
                      : 'bg-[#0b3b2c]'
                }`}
              >
                {product.badge}
              </span>
            )}
          </div>

          {/* Wishlist Button on Top Right */}
          <button
            type="button"
            onClick={handleToggleWishlist}
            aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
            aria-pressed={isWishlisted}
            className="group/wish absolute top-1 right-1 sm:top-2 sm:right-2 z-10 flex size-11 sm:size-8 items-center justify-center cursor-pointer"
          >
            <span className="flex size-9 sm:size-8 items-center justify-center rounded-full bg-white/90 backdrop-blur-xs text-[#14211d] shadow-xs group-hover/wish:scale-110 group-active/wish:scale-95 transition-all">
              <Heart
                aria-hidden="true"
                className={`h-4 w-4 transition-colors ${
                  isWishlisted
                    ? 'fill-rose-500 text-rose-500'
                    : 'text-gray-500 hover:text-rose-500'
                }`}
              />
            </span>
          </button>

          {/* Quick View Button (hover overlay) */}
          {handleQuickAction && (
            <div className="absolute inset-x-3 bottom-3 z-10 hidden sm:flex items-center justify-center opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 group-focus-within:opacity-100 group-focus-within:translate-y-0 transition-all duration-300">
              <button
                type="button"
                onClick={preview}
                className="w-full flex items-center justify-center gap-1.5 rounded-full bg-white/95 backdrop-blur-xs py-2 px-3 text-xs font-semibold text-[#14211d] shadow-md hover:bg-[#0b3b2c] hover:text-white transition-all cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>Quick View</span>
              </button>
            </div>
          )}
        </div>

        {/* Product Meta */}
        <div className="pt-3.5 space-y-1.5">
          {/* Brand & Category & Rating */}
          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-[#708077]">
            <span className="min-w-0 whitespace-normal uppercase tracking-wider font-semibold">
              {product.brand || product.categoryLabel}
            </span>
            {product.reviewsCount > 0 && <div className="flex shrink-0 items-center gap-1">
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
              <span className="font-semibold text-[#14211d]">{product.rating}</span>
              <span className="text-gray-400">({product.reviewsCount})</span>
            </div>}
          </div>

          {/* Product Name */}
          <Link to={productUrl} className="block group">
            <h3 className="font-sans text-xs sm:text-[13.5px] font-semibold text-[#14211d] line-clamp-2 group-hover:text-[#0b3b2c] transition-colors">
              {product.name}
            </h3>
          </Link>

          {/* Color Swatches */}
          {product.colors && product.colors.length > 0 && (
            <div className="flex flex-wrap items-center gap-0.5 sm:gap-1.5 pt-0.5">
              {product.colors.map((color) => {
                const isSelected = selectedColor === color.name;
                return (
                  <button
                    key={color.name}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSwatch(color.name);
                    }}
                    aria-label={color.name} aria-pressed={isSelected} title={color.name}
                    className="group/swatch flex size-11 sm:size-7 items-center justify-center rounded-full cursor-pointer"
                  >
                    <span
                      className={`size-6 sm:size-full rounded-full border border-black/15 transition-transform ${
                        isSelected ? 'ring-2 ring-offset-2 ring-[#0b3b2c]' : 'group-hover/swatch:scale-110'
                      }`}
                      style={{ backgroundColor: color.hex }}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Price & Add to Cart Action */}
      <div className="pt-3 border-t border-gray-100/80 mt-3 flex items-center justify-between gap-2">
        <div className="tabular flex min-w-0 flex-wrap items-baseline gap-x-1 text-xs font-bold text-forest sm:text-sm">
          {money(selectedPrice(product, option))}
          {product.originalPrice != null && <del className="text-[11px] font-normal text-ink-muted">{money(option?.priceOverride ?? product.originalPrice)}</del>}
        </div>
        {handleQuickAction && (
          <button type="button" onClick={preview} aria-label={'Choose options for ' + product.name}
            className="inline-flex size-11 sm:h-10 sm:w-auto shrink-0 items-center justify-center rounded-full bg-forest text-white hover:bg-forest-2 disabled:bg-stone-300 cursor-pointer sm:gap-2 sm:px-4">
            <ShoppingBag size={16} aria-hidden="true" /><span className="hidden text-xs font-semibold sm:inline">{available ? 'Add' : 'Options'}</span>
          </button>
        )}
      </div>
    </TiltCard3D>
  );
}
